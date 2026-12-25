// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {
    IPrimusZKTLS,
    Attestation,
    AttNetworkRequest,
    AttNetworkResponseResolve
} from "@primuslabs/zktls-contracts/src/IPrimusZKTLS.sol";
import {PrimusProofVerifier} from "../../src/PrimusProofVerifier.sol";
import {IndexRegistry} from "../../src/IndexRegistry.sol";
import {IndexClause} from "../../src/IndexClause.sol";
import {TestDollar} from "../../src/test-token/TestDollar.sol";
import {PrimusFHE, uve_uint64, ve_uint64, IFHEExecutor, IFHEAccess} from "../../src/PrimusFHE.sol";

struct Alphatrion {
    address txSenderAddress;
    address signerAddress;
    string ctStoreUrl;
}

interface ILiveExecutor is IFHEExecutor {
    function getVersion() external view returns (string memory);
    function getACLAddress() external view returns (address);
    function getCiphertextVerificationAddress() external view returns (address);
    function getSpaceBridgeConfigAddress() external view returns (address);
    function getChainKeys(uint256[] calldata chainIds) external view returns (uint8[] memory);
}

interface ISpaceBridgeConfig {
    function owner() external view returns (address);
    function getAlphatrionThreshold() external view returns (uint256);
    function getAlphatrionSigners() external view returns (address[] memory);
    function updateAlphatrions(Alphatrion[] calldata newAlphatrions, uint256 newThreshold) external;
}

/// @dev Our contracts against a copy of Primus's REAL contracts on BNB Testnet, taken at the current block.
///      The signer that vouches for encrypted inputs is replaced, because only Primus can sign for it. What it
///      signs is still checked by the real code. Index proofs are signed with a test key too. No encrypted sum is computed here: that happens off chain, on Primus's machines.
contract LivePrimusTest is Test {
    uint256 constant KEY = 0xA77E5702;
    IPrimusZKTLS constant PRIMUS_VERIFIER = IPrimusZKTLS(0xBc074EbE6D39A97Fb35726832300a950e2D94324);
    PrimusProofVerifier verifier;

    ILiveExecutor executor = ILiveExecutor(0xfA1f2CF8B46BA9D0FCa7b6AD484dc69E4A0E1ceb);
    IFHEAccess access = IFHEAccess(0x73d8e6Aa72DFD64ADcdF388411A6EE3F3CFa98B5);
    IndexRegistry registry;
    IndexClause clause;
    TestDollar token;

    address tenant = makeAddr("fork tenant");
    address landlord = makeAddr("fork landlord");
    address stranger = makeAddr("fork stranger");
    address auditor = makeAddr("fork auditor");
    uint40 due;

    function setUp() public {
        assertEq(block.chainid, 97, "run with --fork-url for BNB Testnet");
        verifier = new PrimusProofVerifier(vm.addr(KEY));
        registry = new IndexRegistry(verifier);
        clause = new IndexClause(registry);
        token = new TestDollar(address(clause));
        due = uint40(block.timestamp + 7 days);
        vm.deal(tenant, 1 ether);
        vm.deal(landlord, 1 ether);
        vm.deal(stranger, 1 ether);
    }

    function test_addressesAndVersionMatchTheLiveContracts() public view {
        assertEq(executor.getVersion(), "FHEExecutor v0.1.2");
        assertEq(executor.getACLAddress(), address(access));
        assertEq(address(clause.FHE_EXECUTOR()), address(executor));
        assertEq(address(clause.FHE_ACCESS()), address(access));
        assertEq(clause.quoteAdjust(), 0.000324 ether);
        assertEq(clause.quotePropose(), 0.000108 ether);
    }

    /// @dev Our verifier hashes a proof exactly as Primus's deployed one does, and Primus's refuses our test key.
    function test_ourVerifierHashesLikePrimusDeployedOne() public {
        Attestation memory a = _proof("2026", "M11", "336.040");
        assertEq(
            verifier.encodeAttestation(a), PrimusProofVerifier(address(PRIMUS_VERIFIER)).encodeAttestation(a)
        );
        vm.expectRevert("Invalid signature");
        PRIMUS_VERIFIER.verifyAttestation(a);
    }

    function test_theLiveCheckRefusesAFakeEncryptedAmount() public {
        uve_uint64 memory e = _encrypted(landlord);
        uint256 fee = clause.quotePropose();
        vm.prank(landlord, landlord);
        vm.expectRevert();
        clause.propose{value: fee}(_terms(), e);
    }

    function test_wholeStoryOnPrimusRealContracts() public {
        _replaceInputSigner();
        registry.submit(_proof("2025", "M11", "324.122"), 0);

        uve_uint64 memory e = _encrypted(landlord);
        uint256 fee = clause.quotePropose();
        uint256 g = gasleft();
        vm.prank(landlord, landlord);
        uint256 id = clause.propose{value: fee}(_terms(), e);
        emit log_named_uint("gas propose", g - gasleft());

        bytes32 h = clause.termsHash(id);
        vm.prank(tenant, tenant);
        clause.sign(id, h);

        registry.submit(_proof("2026", "M11", "336.040"), 0);
        vm.warp(due);
        fee = clause.quoteAdjust();
        g = gasleft();
        vm.prank(stranger, stranger);
        clause.adjust{value: fee + 1 ether / 10}(id, 1);
        emit log_named_uint("gas adjust", g - gasleft());

        bytes32 amount = clause.amountAt(id, 1);
        assertTrue(access.isAllowed(amount, tenant));
        assertTrue(access.isAllowed(amount, landlord));
        assertFalse(access.isAllowed(amount, stranger));
        assertFalse(access.isAllowed(amount, auditor));
        assertEq(uint8(uint256(amount) >> 8), 4, "the result is a 64-bit encrypted number");
        assertEq(address(clause).balance, 0);

        vm.prank(tenant);
        clause.addReader(id, 1, auditor);
        assertTrue(access.isAllowed(amount, auditor));
        assertFalse(access.isAllowed(clause.amountAt(id, 0), auditor));

        fee = token.quoteMint();
        vm.prank(tenant, tenant);
        token.mint{value: fee}(500_000);
        vm.prank(tenant, tenant);
        token.setOperator(address(clause), type(uint48).max);
        fee = clause.quotePay(token.quoteTransfer());
        g = gasleft();
        vm.prank(tenant, tenant);
        clause.pay{value: fee}(id, 202701);
        emit log_named_uint("gas pay", g - gasleft());
        assertTrue(access.isAllowed(clause.payments(id)[0].covered, landlord));
        assertFalse(access.isAllowed(clause.payments(id)[0].covered, stranger));
    }

    /// @dev Our quote is what Primus really charges: one wei less and the real contract refuses the sum.
    function test_ourQuoteIsExactlyWhatPrimusNeeds() public {
        FeeProbe p = new FeeProbe();
        uint256 fee = clause.quoteAdjust();
        address fresh = makeAddr("fork fresh payer");
        vm.deal(fresh, 1 ether);
        vm.prank(fresh, fresh);
        vm.expectRevert();
        p.sum{value: fee - 1}();
        vm.prank(fresh, fresh);
        p.sum{value: fee}();
    }

    // ---- helpers ----

    function _replaceInputSigner() internal {
        ISpaceBridgeConfig cfg = ISpaceBridgeConfig(executor.getSpaceBridgeConfigAddress());
        Alphatrion[] memory one = new Alphatrion[](1);
        one[0] = Alphatrion(vm.addr(KEY), vm.addr(KEY), "test");
        vm.prank(cfg.owner());
        cfg.updateAlphatrions(one, 1);
    }

    function _terms() internal view returns (IndexClause.Terms memory t) {
        t.payer = tenant;
        t.payee = landlord;
        t.token = address(token);
        t.currency = "USD";
        t.decimals = 2;
        t.baseMonth = 202511;
        t.steps = new IndexClause.Step[](1);
        t.steps[0] = IndexClause.Step(due, 202611, 1_000_000, 1_050_000);
    }

    /// @dev The same bytes Primus's SDK builds, signed by the replaced signer.
    function _encrypted(address user) internal view returns (uve_uint64 memory e) {
        uint256[] memory ids = new uint256[](1);
        ids[0] = 97;
        uint256 chainKey = executor.getChainKeys(ids)[0];
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = bytes32((uint256(keccak256("some ciphertext")) >> 96 << 96) | (chainKey << 24) | (4 << 8) | 1);

        bytes32 domain = keccak256(
            abi.encode(
                keccak256(
                    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
                ),
                keccak256("CiphertextVerification"),
                keccak256("1"),
                block.chainid,
                executor.getCiphertextVerificationAddress()
            )
        );
        bytes32 message = keccak256(
            abi.encode(
                keccak256(
                    "CiphertextVerificationSignData(bytes32[] ctHandles,address userAddress,address contractAddress,uint256 chainId,bytes extraData)"
                ),
                keccak256(abi.encodePacked(handles)),
                user,
                address(clause),
                block.chainid,
                keccak256(hex"00")
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(KEY, keccak256(abi.encodePacked("\x19\x01", domain, message)));
        e.handle = handles[0];
        e.data = abi.encodePacked(uint8(1), uint8(1), handles[0], r, s, v, hex"00");
    }

    function _proof(string memory year, string memory period, string memory value)
        internal
        view
        returns (Attestation memory a)
    {
        a.request = AttNetworkRequest(registry.SOURCE_URL(), "", "GET", "");
        a.reponseResolve = new AttNetworkResponseResolve[](4);
        a.reponseResolve[0] = AttNetworkResponseResolve("seriesID", "", "$.Results.series[0].seriesID");
        a.reponseResolve[1] = AttNetworkResponseResolve("year", "", "$.Results.series[0].data[0].year");
        a.reponseResolve[2] = AttNetworkResponseResolve("period", "", "$.Results.series[0].data[0].period");
        a.reponseResolve[3] = AttNetworkResponseResolve("value", "", "$.Results.series[0].data[0].value");
        a.data = string.concat(
            '{"seriesID":"CUUR0000SA0","year":"', year, '","period":"', period, '","value":"', value, '"}'
        );
        a.attConditions = string.concat(
            '[{"op":"REVEAL_STRING","field":"$.Results.series[0].seriesID","reveal_id":"seriesID"},',
            '{"op":"REVEAL_STRING","field":"$.Results.series[0].data[0].year","reveal_id":"year"},',
            '{"op":"REVEAL_STRING","field":"$.Results.series[0].data[0].period","reveal_id":"period"},',
            '{"op":"REVEAL_STRING","field":"$.Results.series[0].data[0].value","reveal_id":"value"}]'
        );
        a.timestamp = uint64(block.timestamp) * 1000;
        a.additionParams = '{"algorithmType":"proxytls"}';
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(KEY, verifier.encodeAttestation(a));
        a.signatures = new bytes[](1);
        a.signatures[0] = abi.encodePacked(r, s, v);
    }
}

contract FeeProbe is PrimusFHE {
    function sum() external payable {
        FHE_EXECUTOR.chargeFee{value: msg.value}(msg.sender);
        _div(_add(_mul(_encryptPublic(200_000), 336_040), uint64(162_061)), 324_122);
    }
}
