// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {PrimusZKTLS} from "@primuslabs/zktls-contracts/src/PrimusZKTLS.sol";
import {
    Attestation,
    AttNetworkRequest,
    AttNetworkResponseResolve
} from "@primuslabs/zktls-contracts/src/IPrimusZKTLS.sol";
import {IndexRegistry} from "../src/IndexRegistry.sol";
import {PrimusProofVerifier} from "../src/PrimusProofVerifier.sol";

/// @dev Our verifier must agree with the source code Primus publishes, on every proof and signature.
contract PrimusProofVerifierTest is Test {
    PrimusZKTLS primus;
    PrimusProofVerifier ours;
    uint256 constant KEY = 0xA77E5702;

    function setUp() public {
        primus = new PrimusZKTLS();
        primus.initialize(vm.addr(KEY));
        ours = new PrimusProofVerifier(vm.addr(KEY));
    }

    function testFuzz_agreesWithPrimusSource(Attestation memory a, uint8 kind, bytes memory junk) public view {
        assertEq(ours.encodeAttestation(a), primus.encodeAttestation(a));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(kind % 4 == 0 ? 0xBAD : KEY, ours.encodeAttestation(a));
        a.signatures = new bytes[](kind % 7 == 0 ? 2 : 1);
        a.signatures[0] = kind % 4 == 1 ? junk : abi.encodePacked(r, s, v);
        assertEq(_accepts(address(ours), a), _accepts(address(primus), a));
        if (kind % 4 > 1 && kind % 7 != 0) assertTrue(_accepts(address(ours), a));
    }

    /// @dev A real proof, signed by Primus's real key on 24 December 2026.
    function test_acceptsAGenuinePrimusProof() public {
        (Attestation memory a,) = _load("genuine-primus-proof", 3);
        PrimusProofVerifier real = new PrimusProofVerifier(PRIMUS_KEY);
        real.verifyAttestation(a);
        // Genuine, but not about BLS, so the registry refuses it.
        IndexRegistry registry = new IndexRegistry(real);
        vm.expectRevert(IndexRegistry.WrongRequest.selector);
        registry.submit(a, 0);
        // One character changed.
        a.data = string.concat(a.data, " ");
        vm.expectRevert(PrimusProofVerifier.NotSignedByPrimus.selector);
        real.verifyAttestation(a);
    }

    /// @dev Our own real BLS proofs, signed by Primus's real key on 25 December 2026. Nothing here is simulated.
    function test_recordsGenuineBlsProofs() public {
        vm.warp(1798200000); // later on 25 December 2026
        PrimusProofVerifier real = new PrimusProofVerifier(PRIMUS_KEY);
        IndexRegistry registry = new IndexRegistry(real);
        bytes32 id = registry.SERIES_ID();
        string[3] memory files = ["genuine-bls-2025-M11", "genuine-bls-2026-M11", "genuine-bls-2025-M10"];
        uint24[3] memory months = [uint24(202511), 202611, 202510];
        uint32[3] memory values = [uint32(324122), 336040, 0];
        for (uint256 i; i < 3; ++i) {
            (Attestation memory a, uint256 row) = _load(files[i], 4);
            string memory signed = a.data;
            a.data = vm.replace(signed, "M1", "M0");
            vm.expectRevert(PrimusProofVerifier.NotSignedByPrimus.selector);
            registry.submit(a, row);
            a.data = signed;
            vm.expectRevert(IndexRegistry.WrongFields.selector);
            registry.submit(a, row + 1);

            registry.submit(a, row);
            (IndexRegistry.Status status, IndexRegistry.Entry memory e) = registry.entry(id, months[i]);
            assertEq(uint8(status), uint8(i == 2 ? IndexRegistry.Status.NotPublished : IndexRegistry.Status.Published));
            assertEq(e.value, values[i]);
            assertEq(e.attestor, PRIMUS_KEY);
        }
    }

    address private constant PRIMUS_KEY = 0x5Ed3176045F68617B0958a61ac1868875C98C14d;

    function _load(string memory name, uint256 fields) private view returns (Attestation memory a, uint256 row) {
        string memory j = vm.readFile(string.concat("test/fixtures/", name, ".json"));
        if (vm.keyExistsJson(j, ".row")) row = vm.parseJsonUint(j, ".row");
        a.recipient = vm.parseJsonAddress(j, ".proof.recipient");
        a.request = AttNetworkRequest(vm.parseJsonString(j, ".proof.request.url"), "", "GET", "");
        a.reponseResolve = new AttNetworkResponseResolve[](fields);
        for (uint256 i; i < fields; ++i) {
            string memory at = string.concat(".proof.reponseResolve[", vm.toString(i), "]");
            a.reponseResolve[i].keyName = vm.parseJsonString(j, string.concat(at, ".keyName"));
            a.reponseResolve[i].parsePath = vm.parseJsonString(j, string.concat(at, ".parsePath"));
        }
        a.data = vm.parseJsonString(j, ".proof.data");
        a.attConditions = vm.parseJsonString(j, ".proof.attConditions");
        a.timestamp = uint64(vm.parseJsonUint(j, ".proof.timestamp"));
        a.additionParams = vm.parseJsonString(j, ".proof.additionParams");
        a.signatures = vm.parseJsonBytesArray(j, ".proof.signatures");
    }

    function _accepts(address v, Attestation memory a) internal view returns (bool ok) {
        (ok,) = v.staticcall(abi.encodeCall(PrimusZKTLS.verifyAttestation, (a)));
    }

    function test_refusesAMissingAttestor() public {
        vm.expectRevert("no attestor");
        new PrimusProofVerifier(address(0));
    }
}
