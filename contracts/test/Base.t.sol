// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {PrimusProofVerifier} from "../src/PrimusProofVerifier.sol";
import {
    Attestation,
    AttNetworkRequest,
    AttNetworkResponseResolve,
    Attestor
} from "@primuslabs/zktls-contracts/src/IPrimusZKTLS.sol";
import {IndexRegistry} from "../src/IndexRegistry.sol";
import {IndexClause} from "../src/IndexClause.sol";
import {TestDollar} from "../src/test-token/TestDollar.sol";
import {uve_uint64} from "../src/PrimusFHE.sol";
import {SimulatedAccess, SimulatedExecutor} from "../sim/SimulatedPrimusFHE.sol";

/// @dev Local simulation. Proofs are signed with a test key and checked by our verifier, which
///      test/PrimusProofVerifier.t.sol compares with Primus's published source. Encrypted maths runs on our simulator, which copies the live contract's rules.
abstract contract Base is Test {
    address constant ACCESS = 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512;
    address constant EXECUTOR = 0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9;
    uint256 constant ATTESTOR_KEY = 0xA77E5702;

    IndexRegistry registry;
    IndexClause clause;
    TestDollar token;
    SimulatedExecutor fhe;
    bytes32 series;

    address tenant = makeAddr("tenant");
    address landlord = makeAddr("landlord");
    address stranger = makeAddr("stranger");
    address auditor = makeAddr("auditor");

    uint40 constant START = 1798156800; // 25 December 2026
    uint40 constant DUE_1 = 1830297600; // 1 January 2028
    uint40 constant DUE_2 = 1861920000; // 1 January 2029

    function setUp() public virtual {
        vm.warp(START);
        deployCodeTo("SimulatedPrimusFHE.sol:SimulatedAccess", abi.encode(EXECUTOR), ACCESS);
        deployCodeTo("SimulatedPrimusFHE.sol:SimulatedExecutor", abi.encode(ACCESS), EXECUTOR);
        fhe = SimulatedExecutor(EXECUTOR);

        registry = new IndexRegistry(new PrimusProofVerifier(vm.addr(ATTESTOR_KEY)));
        clause = new IndexClause(registry);
        token = new TestDollar(address(clause));
        series = registry.SERIES_ID();

        vm.deal(tenant, 10 ether);
        vm.deal(landlord, 10 ether);
        vm.deal(stranger, 10 ether);
    }

    // ---- proofs ----

    function _path(uint256 row, string memory field) internal pure returns (string memory) {
        return string.concat("$.Results.series[0].data[", Strings.toString(row), "].", field);
    }

    function _data(string memory id, string memory year, string memory period, string memory value)
        internal
        pure
        returns (string memory)
    {
        return string.concat(
            '{"seriesID":"', id, '","year":"', year, '","period":"', period, '","value":"', value, '"}'
        );
    }

    /// @dev Copied from genuine Primus proofs.
    function _conditions(string memory year, string memory period, string memory value)
        internal
        pure
        returns (string memory)
    {
        return string.concat(
            '[{"op":"REVEAL_STRING","field":"$.Results.series[0].seriesID","reveal_id":"seriesID"},',
            '{"op":"REVEAL_STRING","field":"', year, '","reveal_id":"year"},',
            '{"op":"REVEAL_STRING","field":"', period, '","reveal_id":"period"},',
            '{"op":"REVEAL_STRING","field":"', value, '","reveal_id":"value"}]'
        );
    }

    /// @dev A well-formed, unsigned proof. Tests spoil one part, then sign it.
    function _draft(string memory year, string memory period, string memory value, uint256 row)
        internal
        view
        returns (Attestation memory a)
    {
        a.request = AttNetworkRequest(registry.SOURCE_URL(), "", "GET", "");
        a.reponseResolve = new AttNetworkResponseResolve[](4);
        a.reponseResolve[0] = AttNetworkResponseResolve("seriesID", "", "$.Results.series[0].seriesID");
        a.reponseResolve[1] = AttNetworkResponseResolve("year", "", _path(row, "year"));
        a.reponseResolve[2] = AttNetworkResponseResolve("period", "", _path(row, "period"));
        a.reponseResolve[3] = AttNetworkResponseResolve("value", "", _path(row, "value"));
        a.attConditions = _conditions(_path(row, "year"), _path(row, "period"), _path(row, "value"));
        a.data = _data("CUUR0000SA0", year, period, value);
        a.timestamp = uint64(block.timestamp) * 1000;
        a.additionParams = '{"algorithmType":"proxytls"}';
        a.attestors = new Attestor[](1);
        a.attestors[0] = Attestor(vm.addr(ATTESTOR_KEY), "https://primuslabs.xyz/");
    }

    function _sign(Attestation memory a, uint256 key) internal view returns (Attestation memory) {
        (uint8 v, bytes32 r, bytes32 s) =
            vm.sign(key, PrimusProofVerifier(address(registry.VERIFIER())).encodeAttestation(a));
        a.signatures = new bytes[](1);
        a.signatures[0] = abi.encodePacked(r, s, v);
        return a;
    }

    function _signed(Attestation memory a) internal view returns (Attestation memory) {
        return _sign(a, ATTESTOR_KEY);
    }

    function _prove(string memory year, string memory period, string memory value) internal {
        registry.submit(_signed(_draft(year, period, value, 0)), 0);
    }

    function _proveAt(string memory year, string memory period, string memory value, uint256 time) internal {
        Attestation memory a = _draft(year, period, value, 0);
        a.timestamp = uint64(time) * 1000;
        registry.submit(_signed(a), 0);
    }

    function _status(uint24 month) internal view returns (IndexRegistry.Status s) {
        (s,) = registry.entry(series, month);
    }

    // ---- agreements ----

    function _terms() internal view returns (IndexClause.Terms memory t) {
        t.payer = tenant;
        t.payee = landlord;
        t.token = address(token);
        t.currency = "USD";
        t.decimals = 2;
        t.baseMonth = 202611;
        t.missingMonthRule = IndexClause.MissingMonthRule.PreviousMonth;
        t.steps = new IndexClause.Step[](2);
        t.steps[0] = IndexClause.Step(DUE_1, 202711, 1_000_000, 1_050_000);
        t.steps[1] = IndexClause.Step(DUE_2, 202811, 1_000_000, 1_102_500);
    }

    function _encrypt(uint64 value, address user) internal view returns (uve_uint64 memory e) {
        (e.handle, e.data) = fhe.simulateEncrypt(value, user, address(clause), bytes32(uint256(7)));
    }

    function _propose(IndexClause.Terms memory t, uint64 amount) internal returns (uint256 id) {
        uve_uint64 memory e = _encrypt(amount, landlord);
        uint256 fee = clause.quotePropose();
        vm.prank(landlord, landlord);
        id = clause.propose{value: fee}(t, e);
    }

    function _active(IndexClause.Terms memory t, uint64 amount) internal returns (uint256 id) {
        id = _propose(t, amount);
        bytes32 h = clause.termsHash(id);
        vm.prank(tenant, tenant);
        clause.sign(id, h);
    }

    function _adjust(uint256 id, uint256 step) internal {
        uint256 fee = clause.quoteAdjust();
        vm.prank(stranger, stranger);
        clause.adjust{value: fee}(id, step);
    }

    function _read(bytes32 handle, address who) internal view returns (uint256) {
        return fhe.simulateDecrypt(handle, who);
    }
}
