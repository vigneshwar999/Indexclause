// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Base} from "./Base.t.sol";
import {IndexClause} from "../src/IndexClause.sol";
import {SimulatedExecutor} from "../sim/SimulatedPrimusFHE.sol";

/// @dev Code placed on a normal wallet, as EIP-7702 allows, that calls back in when it gets its change.
contract GreedyWallet {
    IndexClause immutable clause;
    bool public tried;
    bytes public answer;

    constructor(IndexClause c) {
        clause = c;
    }

    receive() external payable {
        if (tried) return;
        tried = true;
        (, answer) = address(clause).call{value: msg.value / 2}(abi.encodeCall(IndexClause.adjust, (1, 2)));
    }
}

/// @dev A token that calls back into the agreement in the middle of a payment.
contract GreedyToken {
    IndexClause clause;
    uint256 id;
    bytes public answer;

    function aim(IndexClause c, uint256 i) external {
        (clause, id) = (c, i);
    }

    function confidentialTransferFrom(address, address, bytes32 amount) external payable returns (bytes32) {
        (, answer) = address(clause).call(abi.encodeCall(IndexClause.adjust, (id, 1)));
        return amount;
    }
}

contract CallerContract {
    function adjust(IndexClause c, uint256 id) external payable {
        c.adjust{value: msg.value}(id, 1);
    }
}

contract AttacksTest is Base {
    bytes4 constant REENTRANT = bytes4(keccak256("ReentrancyGuardReentrantCall()"));

    function test_callingBackWhileGettingChange() public {
        _prove("2026", "M11", "336.040");
        _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        _prove("2028", "M11", "350.000");
        vm.warp(DUE_2);
        vm.etch(stranger, address(new GreedyWallet(clause)).code);
        vm.prank(stranger, stranger);
        clause.adjust{value: 1 ether}(1, 1);
        assertTrue(GreedyWallet(payable(stranger)).tried());
        assertEq(bytes4(GreedyWallet(payable(stranger)).answer()), REENTRANT);
        assertEq(clause.adjustment(1, 2).madeAt, 0);
    }

    function test_tokenThatCallsBackDuringAPayment() public {
        GreedyToken bad = new GreedyToken();
        _prove("2026", "M11", "336.040");
        IndexClause.Terms memory t = _terms();
        t.token = address(bad);
        uint256 id = _active(t, 200_000);
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1);
        bad.aim(clause, id);
        vm.prank(tenant, tenant);
        clause.pay{value: 0.001 ether}(id, 202801);
        assertEq(bytes4(bad.answer()), REENTRANT);
    }

    /// @dev Primus only takes fees from the wallet that sent the transaction, so a multisig cannot do this.
    function test_contractWalletsCannotPayTheFee() public {
        _prove("2026", "M11", "336.040");
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1);
        CallerContract c = new CallerContract();
        uint256 fee = clause.quoteAdjust();
        vm.prank(stranger, stranger);
        vm.expectRevert(SimulatedExecutor.UnauthorizedFeeUser.selector);
        c.adjust{value: fee}(clause, id);
    }

    /// @dev Money sent by mistake is refused, not trapped.
    function test_plainTransfersAreRefused() public {
        vm.prank(stranger);
        (bool ok,) = address(clause).call{value: 1}("");
        assertFalse(ok);
    }
}
