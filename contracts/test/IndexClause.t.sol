// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Base} from "./Base.t.sol";
import {IndexClause} from "../src/IndexClause.sol";
import {IndexRegistry} from "../src/IndexRegistry.sol";
import {PrimusFHE, uve_uint64} from "../src/PrimusFHE.sol";
import {TestDollar} from "../src/test-token/TestDollar.sol";
import {SimulatedAccess, SimulatedExecutor} from "../sim/SimulatedPrimusFHE.sol";

contract IndexClauseTest is Base {
    uint40 constant JAN_2027 = 1798761600;

    function _prove2026() internal {
        _prove("2026", "M11", "336.040");
    }

    /// @dev Real BLS numbers: start November 2025, first change on 1 January 2027 using November 2026.
    function _reference() internal returns (uint256 id) {
        _prove("2025", "M11", "324.122");
        IndexClause.Terms memory t = _terms();
        t.baseMonth = 202511;
        t.steps = new IndexClause.Step[](1);
        t.steps[0] = IndexClause.Step(JAN_2027, 202611, 0, 10_000_000);
        id = _active(t, 200_000);
    }

    // ---- the worked example, checked by hand in docs/CONTRACTS.md ----

    function test_referenceCalculationWithRealBlsNumbers() public {
        uint256 id = _reference();
        _prove2026();
        vm.warp(JAN_2027);
        _adjust(id, 1);
        IndexClause.Adjustment memory r = clause.adjustment(id, 1);
        assertEq(_read(r.amount, tenant), 207_354); // 2,073.54
        assertEq(_read(r.amount, landlord), 207_354);
        assertEq(r.indexNow, 336040);
        assertEq(r.indexBase, 324122);
        assertEq(r.multiplier, 336040);
        assertEq(r.divisor, 324122);
        assertEq(uint8(r.source), uint8(IndexClause.IndexSource.Proven));
    }

    // ---- signing ----

    function test_nothingIsActiveUntilTheOtherPartySigns() public {
        _prove2026();
        uint256 id = _propose(_terms(), 200_000);
        assertEq(uint8(clause.agreement(id).state), uint8(IndexClause.State.Proposed));
        // the other party can read the amount before signing, nobody else can
        bytes32 h = clause.amountAt(id, 0);
        assertEq(_read(h, tenant), 200_000);
        vm.expectRevert(abi.encodeWithSelector(SimulatedExecutor.NotAllowed.selector, h, stranger));
        fhe.simulateDecrypt(h, stranger);

        uint256 fee = clause.quoteAdjust();
        vm.warp(DUE_1);
        vm.expectRevert(
            abi.encodeWithSelector(IndexClause.WrongState.selector, IndexClause.State.Proposed)
        );
        vm.prank(stranger, stranger);
        clause.adjust{value: fee}(id, 1);
    }

    function test_onlyTheOtherPartyCanSignAndOnlyWhatTheySaw() public {
        _prove2026();
        uint256 id = _propose(_terms(), 200_000);
        bytes32 h = clause.termsHash(id);

        vm.prank(landlord);
        vm.expectRevert(IndexClause.NotAParty.selector);
        clause.sign(id, h);
        vm.prank(stranger);
        vm.expectRevert(IndexClause.NotAParty.selector);
        clause.sign(id, h);
        vm.prank(tenant);
        vm.expectRevert(IndexClause.TermsChanged.selector);
        clause.sign(id, bytes32(uint256(h) ^ 1));

        vm.prank(tenant);
        clause.sign(id, h);
        assertEq(uint8(clause.agreement(id).state), uint8(IndexClause.State.Active));
        vm.prank(tenant);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.WrongState.selector, IndexClause.State.Active));
        clause.sign(id, h);
    }

    function test_cannotSignBeforeTheStartingIndexIsProven() public {
        uint256 id = _propose(_terms(), 200_000);
        bytes32 h = clause.termsHash(id);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNotProven.selector, 202611));
        vm.prank(tenant);
        clause.sign(id, h);
        _prove("2026", "M11", "-");
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNotProven.selector, 202611));
        vm.prank(tenant);
        clause.sign(id, h);
    }

    function test_offersExpireOnTheFirstDueDate() public {
        _prove2026();
        uint256 id = _propose(_terms(), 200_000);
        bytes32 h = clause.termsHash(id);
        vm.warp(DUE_1);
        vm.expectRevert(IndexClause.OfferExpired.selector);
        vm.prank(tenant);
        clause.sign(id, h);
    }

    function test_eitherPartyCanWithdrawAnOfferButNotAStranger() public {
        uint256 a = _propose(_terms(), 1);
        uint256 b = _propose(_terms(), 1);
        vm.prank(stranger);
        vm.expectRevert(IndexClause.NotAParty.selector);
        clause.withdraw(a);
        vm.prank(landlord);
        clause.withdraw(a);
        vm.prank(tenant);
        clause.withdraw(b);
        assertEq(uint8(clause.agreement(a).state), uint8(IndexClause.State.Withdrawn));
        bytes32 h = clause.termsHash(b);
        vm.prank(tenant);
        vm.expectRevert(
            abi.encodeWithSelector(IndexClause.WrongState.selector, IndexClause.State.Withdrawn)
        );
        clause.sign(b, h);
    }

    function test_anActiveAgreementCannotBeWithdrawn() public {
        _prove2026();
        uint256 id = _active(_terms(), 1);
        vm.prank(tenant);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.WrongState.selector, IndexClause.State.Active));
        clause.withdraw(id);
    }

    function test_rejectsBadTerms() public {
        for (uint256 i; i < 19; ++i) {
            IndexClause.Terms memory t = _terms();
            if (i == 0) t.payer = landlord; // both sides the same
            if (i == 1) t.payer = address(0);
            if (i == 2) t.steps = new IndexClause.Step[](0);
            if (i == 3) t.steps = new IndexClause.Step[](25);
            if (i == 4) t.baseMonth = 202613;
            if (i == 5) t.baseMonth = 202600;
            if (i == 6) t.decimals = 19;
            if (i == 7) t.currency = 0;
            if (i == 8) t.token = stranger; // not a contract
            if (i == 9) t.steps[0].dueAt = uint40(block.timestamp);
            if (i == 10) t.steps[1].dueAt = t.steps[0].dueAt;
            if (i == 11) t.steps[0].indexMonth = t.baseMonth;
            if (i == 12) t.steps[1].indexMonth = t.steps[0].indexMonth;
            if (i == 13) t.steps[0].indexMonth = 202713;
            if (i == 14) t.steps[0].floorPpm = t.steps[0].capPpm + 1;
            if (i == 15) (t.steps[0].floorPpm, t.steps[0].capPpm) = (0, 0);
            if (i == 16) t.steps[0].capPpm = 10_000_001;
            if (i == 17) t.endsAt = DUE_2;
            if (i == 18) t.baseMonth = 191212;
            uve_uint64 memory e = _encrypt(1, landlord);
            uint256 fee = clause.quotePropose();
            vm.prank(landlord, landlord);
            vm.expectRevert(IndexClause.BadTerms.selector);
            clause.propose{value: fee}(t, e);
        }
        uve_uint64 memory s = _encrypt(1, stranger);
        vm.prank(stranger, stranger);
        vm.expectRevert(IndexClause.NotAParty.selector);
        clause.propose{value: 1}(_terms(), s);
    }

    function test_cannotReuseSomeoneElsesEncryptedAmount() public {
        uve_uint64 memory e = _encrypt(200_000, landlord);
        uint256 fee = clause.quotePropose();
        vm.prank(tenant, tenant);
        vm.expectRevert(
            abi.encodeWithSelector(SimulatedExecutor.InvalidHandleSignature.selector, e.handle, tenant)
        );
        clause.propose{value: fee}(_terms(), e);
    }

    // ---- adjusting ----

    function test_adjustingEarlyTwiceOrAStepThatDoesNotExist() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        uint256 fee = clause.quoteAdjust();
        vm.startPrank(stranger, stranger);

        vm.warp(DUE_1 - 1);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.NotDueYet.selector, DUE_1));
        clause.adjust{value: fee}(id, 1);

        vm.warp(DUE_1);
        clause.adjust{value: fee}(id, 1);
        vm.expectRevert(IndexClause.AlreadyAdjusted.selector);
        clause.adjust{value: fee}(id, 1);
        vm.expectRevert(IndexClause.NoSuchStep.selector);
        clause.adjust{value: fee}(id, 0);
        vm.expectRevert(IndexClause.NoSuchStep.selector);
        clause.adjust{value: fee}(id, 3);
    }

    function test_strangersCanTriggerButNeverRead() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1);
        _adjust(id, 1); // sent by the stranger
        bytes32 h = clause.amountAt(id, 1);
        assertEq(_read(h, tenant), 205_928); // 2000.00 x 346.000 / 336.040 = 2059.278...
        vm.expectRevert(abi.encodeWithSelector(SimulatedExecutor.NotAllowed.selector, h, stranger));
        fhe.simulateDecrypt(h, stranger);
        // nor by asking the access contract directly
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(SimulatedAccess.SenderNotAllowed.selector, stranger));
        SimulatedAccess(ACCESS).accessPolicy(h, stranger, 0);
    }

    function test_cap() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "399.000");
        vm.warp(DUE_1);
        _adjust(id, 1);
        IndexClause.Adjustment memory r = clause.adjustment(id, 1);
        assertEq(_read(r.amount, tenant), 210_000); // held at 105%
        assertEq(r.multiplier, 1_050_000);
        assertEq(r.divisor, 1_000_000);
        assertEq(r.indexNow, 399_000, "the proven number is still shown");
    }

    function test_floorStopsAFallingIndexLoweringTheAmount() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "320.000");
        vm.warp(DUE_1);
        _adjust(id, 1);
        assertEq(_read(clause.amountAt(id, 1), tenant), 200_000);
    }

    function test_fallingIndexLowersTheAmountWhenTheFloorAllowsIt() public {
        _prove2026();
        IndexClause.Terms memory t = _terms();
        t.steps[0].floorPpm = 900_000;
        uint256 id = _active(t, 200_000);
        _prove("2027", "M11", "320.000");
        vm.warp(DUE_1);
        _adjust(id, 1);
        assertEq(_read(clause.amountAt(id, 1), tenant), 190_454); // 190453.5...
    }

    function test_laterStepsStartFromTheOriginalAmount() public {
        _prove2026();
        IndexClause.Terms memory t = _terms();
        t.steps[1].capPpm = 2_000_000;
        uint256 id = _active(t, 200_000);
        _prove("2027", "M11", "399.000"); // held at 105%
        _prove("2028", "M11", "346.000");
        vm.warp(DUE_2);
        _adjust(id, 2); // out of order on purpose
        assertEq(clause.agreement(id).currentStep, 2);
        assertEq(_read(clause.amountAt(id, 2), tenant), 205_928); // same as one step from the start
        _adjust(id, 1);
        assertEq(clause.agreement(id).currentStep, 2, "an older step never becomes the current one");
        assertEq(_read(clause.amountAt(id, 1), tenant), 210_000);
    }

    function test_unprovenMonthNeverGuessed() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        vm.warp(DUE_1);
        uint256 fee = clause.quoteAdjust();
        vm.prank(stranger, stranger);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNotProven.selector, 202711));
        clause.adjust{value: fee}(id, 1);
    }

    // ---- October 2025, with the real numbers on either side ----

    function _october(IndexClause.MissingMonthRule rule) internal returns (uint256 id) {
        _prove("2025", "M08", "323.976");
        IndexClause.Terms memory t = _terms();
        t.baseMonth = 202508;
        t.missingMonthRule = rule;
        t.steps = new IndexClause.Step[](1);
        t.steps[0] = IndexClause.Step(JAN_2027, 202510, 0, 10_000_000);
        id = _active(t, 200_000);
        _prove("2025", "M10", "-");
    }

    function test_missingMonth_previousMonthRule() public {
        uint256 id = _october(IndexClause.MissingMonthRule.PreviousMonth);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNotProven.selector, 202509));
        clause.indexFor(id, 202510);
        _prove("2025", "M09", "324.800");
        (uint32 v, IndexClause.IndexSource s) = clause.indexFor(id, 202510);
        assertEq(v, 324_800);
        assertEq(uint8(s), uint8(IndexClause.IndexSource.PreviousMonth));
        vm.warp(JAN_2027);
        _adjust(id, 1);
        assertEq(uint8(clause.adjustment(id, 1).source), uint8(IndexClause.IndexSource.PreviousMonth));
    }

    function test_missingMonth_neighbourMeanRule() public {
        uint256 id = _october(IndexClause.MissingMonthRule.NeighbourMean);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNotProven.selector, 202509));
        clause.indexFor(id, 202510);
        _prove("2025", "M09", "324.800");
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNotProven.selector, 202511));
        clause.indexFor(id, 202510);
        _prove("2025", "M11", "324.122");
        (uint32 v, IndexClause.IndexSource s) = clause.indexFor(id, 202510);
        assertEq(v, 324_461);
        assertEq(uint8(s), uint8(IndexClause.IndexSource.NeighbourMean));
    }

    function test_missingMonth_waitRuleNeedsTheSameNumberFromBoth() public {
        uint256 id = _october(IndexClause.MissingMonthRule.WaitForBoth);
        vm.warp(JAN_2027);
        uint256 fee = clause.quoteAdjust();
        vm.prank(stranger, stranger);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNeedsAgreement.selector, 202510));
        clause.adjust{value: fee}(id, 1);

        vm.prank(tenant);
        clause.agreeIndex(id, 202510, 324_400);
        vm.prank(landlord);
        clause.agreeIndex(id, 202510, 324_500);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNeedsAgreement.selector, 202510));
        clause.indexFor(id, 202510);

        vm.prank(tenant);
        clause.agreeIndex(id, 202510, 324_500);
        (uint32 v, IndexClause.IndexSource s) = clause.indexFor(id, 202510);
        assertEq(v, 324_500);
        assertEq(uint8(s), uint8(IndexClause.IndexSource.AgreedByBoth));
        _adjust(id, 1);

        vm.prank(tenant);
        vm.expectRevert(IndexClause.AlreadySettled.selector);
        clause.agreeIndex(id, 202510, 1);
    }

    function test_neighbourMeanAcrossTheNewYear() public {
        _prove("2026", "M10", "300.000");
        IndexClause.Terms memory t = _terms();
        t.baseMonth = 202610;
        t.missingMonthRule = IndexClause.MissingMonthRule.NeighbourMean;
        uint256 id = _active(t, 1);
        _prove("2026", "M12", "-");
        _prove("2026", "M11", "300.000");
        _prove("2027", "M01", "300.000");
        (uint32 v,) = clause.indexFor(id, 202612);
        assertEq(v, 300_000);
        _prove("2027", "M02", "-");
        _prove("2027", "M03", "-"); // two in a row: the rule has no answer
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNeedsAgreement.selector, 202702));
        clause.indexFor(id, 202702);
    }

    function test_previousMonthRuleWalksBackOverTheNewYear() public {
        _prove("2026", "M11", "300.000");
        uint256 id = _active(_terms(), 1);
        _prove("2026", "M12", "-");
        _prove("2027", "M01", "-");
        (uint32 v,) = clause.indexFor(id, 202701);
        assertEq(v, 300_000);
    }

    /// @dev Looking back must stop at a disputed month, not pick an older one nobody chose.
    function test_previousMonthRuleStopsAtADisputedMonth() public {
        _prove("2026", "M11", "300.000");
        uint256 id = _active(_terms(), 1);
        _prove("2026", "M12", "301.000");
        _prove("2026", "M12", "301.001");
        _prove("2027", "M01", "-");
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNeedsAgreement.selector, 202701));
        clause.indexFor(id, 202701);
        vm.prank(tenant);
        clause.agreeIndex(id, 202701, 301_000);
        vm.prank(landlord);
        clause.agreeIndex(id, 202701, 301_000);
        (uint32 v, IndexClause.IndexSource s) = clause.indexFor(id, 202701);
        assertEq(v, 301_000);
        assertEq(uint8(s), uint8(IndexClause.IndexSource.AgreedByBoth));
    }

    // ---- disputes ----

    function test_disputedMonthPausesUntilBothAgree() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        _prove("2027", "M11", "346.001");
        vm.warp(DUE_1);
        uint256 fee = clause.quoteAdjust();
        vm.prank(stranger, stranger);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexDisputed.selector, 202711));
        clause.adjust{value: fee}(id, 1);

        vm.prank(tenant);
        clause.agreeIndex(id, 202711, 346_000);
        vm.prank(landlord);
        clause.agreeIndex(id, 202711, 346_000);
        _adjust(id, 1);
        assertEq(uint8(clause.adjustment(id, 1).source), uint8(IndexClause.IndexSource.AgreedByBoth));
    }

    function test_disputedStartingMonthPausesToo() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        _prove("2026", "M11", "336.041");
        vm.warp(DUE_1);
        uint256 fee = clause.quoteAdjust();
        vm.prank(stranger, stranger);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexDisputed.selector, 202611));
        clause.adjust{value: fee}(id, 1);
    }

    function test_partiesCannotOverrideAProvenNumber() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        vm.prank(tenant);
        vm.expectRevert(IndexClause.AlreadySettled.selector);
        clause.agreeIndex(id, 202611, 1);
        vm.prank(stranger);
        vm.expectRevert(IndexClause.NotAParty.selector);
        clause.agreeIndex(id, 202711, 1);
    }

    /// @dev If BLS closes its API or Primus changes its key, no proof can ever arrive. The two parties must
    ///      still be able to carry on together, and a proof that does turn up must win.
    function test_bothPartiesCanCarryOnWhenNoProofEverArrives() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        vm.prank(tenant);
        clause.agreeIndex(id, 202711, 340_000);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.IndexNotProven.selector, 202711));
        clause.indexFor(id, 202711); // one party alone changes nothing
        vm.prank(landlord);
        clause.agreeIndex(id, 202711, 340_000);
        (uint32 v, IndexClause.IndexSource s) = clause.indexFor(id, 202711);
        assertEq(v, 340_000);
        assertEq(uint8(s), uint8(IndexClause.IndexSource.AgreedByBoth));

        _prove("2027", "M11", "346.000");
        (v, s) = clause.indexFor(id, 202711);
        assertEq(v, 346_000);
        assertEq(uint8(s), uint8(IndexClause.IndexSource.Proven));
    }

    function test_agreedNumbersMustBeSensible() public {
        _prove2026();
        uint256 id = _active(_terms(), 1);
        uint32 tooBig = registry.MAX_VALUE() + 1;
        vm.startPrank(tenant);
        vm.expectRevert(IndexClause.BadTerms.selector);
        clause.agreeIndex(id, 202711, 0);
        vm.expectRevert(IndexClause.BadTerms.selector);
        clause.agreeIndex(id, 202711, tooBig);
        vm.expectRevert(IndexClause.BadTerms.selector);
        clause.agreeIndex(id, 202713, 1);
        vm.stopPrank();
        uint256 offer = _propose(_terms(), 1);
        vm.prank(tenant);
        vm.expectRevert(
            abi.encodeWithSelector(IndexClause.WrongState.selector, IndexClause.State.Proposed)
        );
        clause.agreeIndex(offer, 202711, 1);
    }

    // ---- fees ----

    function test_chargesTheLivePriceAndReturnsTheRest() public {
        _prove2026();
        assertEq(clause.quotePropose(), 0.000108 ether); // compare 0.000072 + choose 0.000036
        assertEq(clause.quoteAdjust(), 0.000324 ether); // three sums at 0.000108
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1);
        uint256 before = stranger.balance;
        vm.prank(stranger, stranger);
        clause.adjust{value: 1 ether}(id, 1);
        assertEq(before - stranger.balance, 0.000324 ether);
        assertEq(fhe.credit(stranger), 0, "exactly what the maths cost");
        assertEq(address(clause).balance, 0);
    }

    function test_refusesTooLittle() public {
        uve_uint64 memory e = _encrypt(1, landlord);
        uint256 fee = clause.quotePropose();
        vm.prank(landlord, landlord);
        vm.expectRevert(abi.encodeWithSelector(PrimusFHE.FeeTooLow.selector, fee - 1, fee));
        clause.propose{value: fee - 1}(_terms(), e);
    }

    function test_refundFailureStopsTheTransaction() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1);
        vm.etch(stranger, hex"fe"); // cannot receive money
        vm.prank(stranger, stranger);
        vm.expectRevert(PrimusFHE.RefundFailed.selector);
        clause.adjust{value: 1 ether}(id, 1);
    }

    // ---- payments ----

    function _funded(uint64 money) internal returns (uint256 id) {
        _prove2026();
        id = _active(_terms(), 200_000);
        uint256 fee = token.quoteMint();
        vm.startPrank(tenant, tenant);
        token.mint{value: fee}(money);
        token.setOperator(address(clause), type(uint48).max);
        vm.stopPrank();
    }

    function _pay(uint256 id, uint24 period) internal {
        uint256 fee = clause.quotePay(token.quoteTransfer());
        vm.prank(tenant, tenant);
        clause.pay{value: fee}(id, period);
    }

    function test_paymentThatCoversTheAmount() public {
        uint256 id = _funded(500_000);
        _pay(id, 202701);
        IndexClause.Payment memory p = clause.payments(id)[0];
        assertEq(_read(p.covered, landlord), 1);
        assertEq(_read(p.covered, tenant), 1);
        assertEq(_read(p.amount, landlord), 200_000);
        assertEq(_read(token.confidentialBalanceOf(landlord), landlord), 200_000);
        assertEq(_read(token.confidentialBalanceOf(tenant), tenant), 300_000);
        assertEq(p.period, 202701);
        // outsiders see that a payment was tried, not whether it was enough
        vm.expectRevert(abi.encodeWithSelector(SimulatedExecutor.NotAllowed.selector, p.covered, stranger));
        fhe.simulateDecrypt(p.covered, stranger);
        // The quote allows for an addition to an existing balance. Minting to and paying an empty one each
        // skip it, so two additions are left over as the payer's credit with Primus.
        assertEq(fhe.credit(tenant), 2 * 0.000108 ether);
        _pay(id, 202702);
        assertEq(fhe.credit(tenant), 2 * 0.000108 ether, "after that the quote is exact");
    }

    function test_paymentWithTooLittleMoneyMovesNothingAndSaysSo() public {
        uint256 id = _funded(199_999);
        _pay(id, 202701);
        IndexClause.Payment memory p = clause.payments(id)[0];
        assertEq(_read(p.covered, landlord), 0);
        assertEq(_read(p.amount, landlord), 0);
        assertEq(_read(token.confidentialBalanceOf(tenant), tenant), 199_999);
        // the public record looks the same either way
        assertEq(p.step, 0);
    }

    function test_paymentUsesTheRaisedAmount() public {
        uint256 id = _funded(500_000);
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1);
        _adjust(id, 1);
        _pay(id, 202801);
        _pay(id, 202801);
        assertEq(clause.payments(id).length, 2);
        assertEq(clause.payments(id)[0].step, 1);
        assertEq(_read(clause.payments(id)[1].amount, landlord), 205_928);
    }

    function test_whoCanPayAndWhen() public {
        uint256 id = _funded(500_000);
        uint256 fee = clause.quotePay(token.quoteTransfer());
        vm.prank(landlord, landlord);
        vm.expectRevert(IndexClause.NotThePayer.selector);
        clause.pay{value: fee}(id, 202701);
        vm.startPrank(tenant, tenant);
        vm.expectRevert(IndexClause.BadTerms.selector);
        clause.pay{value: fee}(id, 202713);
        token.setOperator(address(clause), 0);
        vm.expectRevert(TestDollar.NotOperator.selector);
        clause.pay{value: fee}(id, 202701);
        vm.stopPrank();

        IndexClause.Terms memory t = _terms();
        t.token = address(0);
        uint256 noToken = _active(t, 1);
        vm.prank(tenant, tenant);
        vm.expectRevert(IndexClause.NoToken.selector);
        clause.pay{value: fee}(noToken, 202701);

        uint256 offer = _propose(_terms(), 1);
        vm.prank(tenant, tenant);
        vm.expectRevert(
            abi.encodeWithSelector(IndexClause.WrongState.selector, IndexClause.State.Proposed)
        );
        clause.pay{value: fee}(offer, 202701);
    }

    function test_tokenRules() public {
        uint256 id = _funded(500_000);
        bytes32 h = clause.amountAt(id, 0);
        vm.prank(stranger, stranger);
        vm.expectRevert(TestDollar.NotOperator.selector);
        token.confidentialTransferFrom(tenant, stranger, h);
        vm.prank(stranger, stranger);
        vm.expectRevert(TestDollar.NotAllowedToUseAmount.selector);
        token.confidentialTransferFrom(stranger, tenant, h);
        vm.prank(landlord, landlord);
        vm.expectRevert(TestDollar.NoBalance.selector);
        token.confidentialTransferFrom(landlord, tenant, h);
        vm.prank(tenant, tenant);
        vm.expectRevert(TestDollar.MintTooLarge.selector);
        token.mint(0);
        uint256 fee = token.quoteTransfer();
        // a direct transfer pays its own fee, and the holder must first let the token use the amount
        vm.prank(tenant);
        SimulatedAccess(ACCESS).accessPolicy(h, address(token), 0);
        vm.prank(tenant, tenant);
        token.confidentialTransferFrom{value: fee}(tenant, landlord, h);
        assertEq(_read(token.confidentialBalanceOf(landlord), landlord), 200_000);
    }

    // ---- readers ----

    function test_eachPartyCanAddOneReaderPerAmount() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1);
        _adjust(id, 1);

        vm.prank(stranger);
        vm.expectRevert(IndexClause.NotAParty.selector);
        clause.addReader(id, 1, stranger);
        vm.startPrank(tenant);
        vm.expectRevert(IndexClause.BadReader.selector);
        clause.addReader(id, 1, landlord);
        vm.expectRevert(IndexClause.BadReader.selector);
        clause.addReader(id, 1, address(0));
        vm.expectRevert(IndexClause.NoAmountYet.selector);
        clause.addReader(id, 2, auditor);
        clause.addReader(id, 1, auditor);
        vm.expectRevert(IndexClause.ReaderAlreadyAdded.selector);
        clause.addReader(id, 1, stranger);
        vm.stopPrank();

        assertEq(_read(clause.amountAt(id, 1), auditor), 205_928);
        assertEq(clause.readerOf(id, 1, tenant), auditor);
        bytes32 start = clause.amountAt(id, 0);
        vm.expectRevert(abi.encodeWithSelector(SimulatedExecutor.NotAllowed.selector, start, auditor));
        fhe.simulateDecrypt(start, auditor); // one amount, not the others
    }

    // ---- ending ----

    function test_endingNeedsBoth() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        vm.prank(stranger);
        vm.expectRevert(IndexClause.NotAParty.selector);
        clause.requestEnd(id);
        vm.prank(tenant);
        clause.requestEnd(id);
        assertEq(uint8(clause.agreement(id).state), uint8(IndexClause.State.Active));
        vm.prank(landlord);
        clause.requestEnd(id);
        assertEq(uint8(clause.agreement(id).state), uint8(IndexClause.State.Ended));
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1);
        uint256 fee = clause.quoteAdjust();
        vm.prank(stranger, stranger);
        vm.expectRevert(IndexClause.AfterTheEnd.selector);
        clause.adjust{value: fee}(id, 1);
        vm.prank(tenant);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.WrongState.selector, IndexClause.State.Ended));
        clause.requestEnd(id);
    }

    function test_aChangeThatFellDueBeforeTheEndCanStillBeWorkedOut() public {
        _prove2026();
        uint256 id = _active(_terms(), 200_000);
        _prove("2027", "M11", "346.000");
        vm.warp(DUE_1 + 1);
        vm.prank(tenant);
        clause.requestEnd(id);
        vm.prank(landlord);
        clause.requestEnd(id);
        _adjust(id, 1);
        assertEq(_read(clause.amountAt(id, 1), tenant), 205_928);
    }

    function test_endDateNeedsNoTransaction() public {
        _prove2026();
        IndexClause.Terms memory t = _terms();
        t.endsAt = DUE_2 + 30 days;
        uint256 id = _active(t, 200_000);
        vm.warp(t.endsAt - 1);
        assertEq(uint8(clause.agreement(id).state), uint8(IndexClause.State.Active));
        vm.warp(t.endsAt);
        assertEq(uint8(clause.agreement(id).state), uint8(IndexClause.State.Ended));
        assertEq(clause.agreement(id).endedAt, t.endsAt);
        vm.prank(tenant);
        vm.expectRevert(abi.encodeWithSelector(IndexClause.WrongState.selector, IndexClause.State.Ended));
        clause.requestEnd(id);
    }

    // ---- chain ----

    function test_refusesAnUnknownChain() public {
        vm.chainId(56);
        vm.expectRevert(abi.encodeWithSelector(PrimusFHE.UnsupportedChain.selector, 56));
        new IndexClause(registry);
    }

    // ---- size limits ----

    function test_largestAmountTimesLargestRiseDoesNotOverflow() public {
        _prove("2026", "M11", "0.001");
        IndexClause.Terms memory t = _terms();
        t.steps[0].capPpm = 10_000_000;
        uint256 id = _active(t, clause.MAX_BASE_AMOUNT());
        _prove("2027", "M11", "9999.999");
        vm.warp(DUE_1);
        _adjust(id, 1);
        assertEq(_read(clause.amountAt(id, 1), tenant), uint256(clause.MAX_BASE_AMOUNT()) * 10);
    }

    function test_anAmountOverTheLimitBecomesZeroAndTheOtherPartySeesIt() public {
        uint256 id = _propose(_terms(), clause.MAX_BASE_AMOUNT() + 1);
        assertEq(_read(clause.amountAt(id, 0), tenant), 0);
        id = _propose(_terms(), type(uint64).max);
        assertEq(_read(clause.amountAt(id, 0), tenant), 0);
    }

    /// @dev The encrypted result always equals the same sum done with unlimited-size plain numbers.
    function testFuzz_matchesPlainMaths(uint64 amount, uint32 base, uint32 now_, uint32 floor_, uint32 cap_) public {
        amount = uint64(bound(amount, 0, clause.MAX_BASE_AMOUNT()));
        base = uint32(bound(base, 1, registry.MAX_VALUE()));
        now_ = uint32(bound(now_, 1, registry.MAX_VALUE()));
        cap_ = uint32(bound(cap_, 1, 10_000_000));
        floor_ = uint32(bound(floor_, 0, cap_));

        _prove("2026", "M11", _text(base));
        IndexClause.Terms memory t = _terms();
        (t.steps[0].floorPpm, t.steps[0].capPpm) = (floor_, cap_);
        uint256 id = _active(t, amount);
        _prove("2027", "M11", _text(now_));
        vm.warp(DUE_1);
        _adjust(id, 1);

        (uint256 num, uint256 den) = (now_, base);
        if (uint256(now_) * 1e6 < uint256(floor_) * base) (num, den) = (floor_, 1e6);
        else if (uint256(now_) * 1e6 > uint256(cap_) * base) (num, den) = (cap_, 1e6);
        assertEq(_read(clause.amountAt(id, 1), landlord), (uint256(amount) * num * 2 + den) / (2 * den));
    }

    function _text(uint32 v) internal pure returns (string memory) {
        bytes memory f = bytes(vm.toString(uint256(v % 1000) + 1000));
        f[0] = ".";
        return string.concat(vm.toString(uint256(v / 1000)), string(f));
    }
}
