// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {PrimusFHE, ve_uint64, ve_bool, uve_uint64} from "./PrimusFHE.sol";
import {IndexRegistry} from "./IndexRegistry.sol";

interface IConfidentialToken {
    /// @return the encrypted amount that really moved, which is zero if the balance was too small
    function confidentialTransferFrom(address from, address to, bytes32 amount) external payable returns (bytes32);
}

/// @title Agreements whose amount follows an official index while staying encrypted
/// @notice Two people agree on an encrypted amount and public rules. When a date comes, anyone can trigger
///         the change. The index number is proven, the sum is done on the encrypted amount, and only the
///         two parties can read the result.
///
///         new amount = starting amount x index now / index at the start
///
///         Always from the starting amount, never from the last one, so rounding does not build up.
///         Rounded to the nearest smallest unit, with exact halves rounded up.
/// @dev No owner, no upgrades, no protocol fee. The only fee goes to Primus for the encrypted maths.
contract IndexClause is PrimusFHE, ReentrancyGuardTransient {
    // ---- types ----

    enum State {
        None,
        Proposed,
        Active,
        Ended,
        Withdrawn // proposer cancelled or the other party declined
    }

    /// @notice What to do when BLS never published a month. Both parties accept one at signing.
    enum MissingMonthRule {
        PreviousMonth, // use the latest published month before it
        NeighbourMean, // BLS's own approximation: geometric mean of the months on either side
        WaitForBoth // pause until both parties agree on a number
    }

    enum IndexSource {
        Proven,
        PreviousMonth,
        NeighbourMean,
        AgreedByBoth // not proven, both parties typed the same number
    }

    /// @notice One planned change. Limits are in millionths of the starting amount: 1_050_000 is 105%.
    struct Step {
        uint40 dueAt;
        uint24 indexMonth; // 202611 is November 2026
        uint32 floorPpm;
        uint32 capPpm;
    }

    /// @notice Everything here is public forever.
    struct Terms {
        address payer;
        address payee;
        address token; // confidential token used for payments, or zero for none
        bytes3 currency;
        uint8 decimals;
        uint24 baseMonth;
        uint40 endsAt; // zero for no end date
        MissingMonthRule missingMonthRule;
        Step[] steps;
    }

    /// @notice The full sum, except the two encrypted amounts.
    struct Adjustment {
        bytes32 amount; // encrypted
        uint32 indexNow;
        uint32 indexBase;
        IndexSource source;
        IndexSource baseSource;
        uint32 multiplier; // after the floor and cap
        uint32 divisor;
        uint40 madeAt;
    }

    struct Payment {
        bytes32 amount; // encrypted: what moved
        bytes32 covered; // encrypted yes or no: did it cover the amount due
        uint40 paidAt;
        uint24 period; // the payer's label, for example 202612
        uint8 step;
    }

    struct Agreement {
        State state;
        address proposer;
        uint40 signedAt;
        uint40 endedAt;
        bool payerWantsEnd;
        bool payeeWantsEnd;
        uint8 currentStep; // 0 is the starting amount
        bytes32 baseAmount; // encrypted
        Terms terms;
    }

    // ---- limits ----

    /// @notice Largest starting amount: 1,099,511,627,775 of the smallest unit (about 11 billion with cents).
    uint64 public constant MAX_BASE_AMOUNT = 2 ** 40 - 1;
    /// @notice An amount can never grow past ten times its start.
    uint32 public constant MAX_CAP_PPM = 10_000_000;
    uint32 private constant PPM = 1_000_000;
    uint256 public constant MAX_STEPS = 24;

    // ---- storage ----

    IndexRegistry public immutable REGISTRY;
    bytes32 public immutable SERIES_ID;

    uint256 public count;
    mapping(uint256 id => Agreement) private _agreements;
    mapping(uint256 id => mapping(uint256 step => Adjustment)) private _adjustments;
    mapping(uint256 id => Payment[]) private _payments;
    mapping(uint256 id => mapping(uint24 month => mapping(address party => uint32))) private _offers;
    mapping(uint256 id => mapping(uint24 month => uint32)) private _agreedIndex;
    mapping(uint256 id => mapping(uint256 step => mapping(address party => address))) private _readers;

    // ---- events ----

    event Proposed(uint256 indexed id, address indexed proposer, address indexed other, bytes32 termsHash);
    event Withdrawn(uint256 indexed id, address by);
    event Signed(uint256 indexed id, address by);
    event Adjusted(
        uint256 indexed id,
        uint256 indexed step,
        uint32 indexNow,
        uint32 indexBase,
        uint32 multiplier,
        uint32 divisor,
        IndexSource source
    );
    event IndexOffered(uint256 indexed id, uint24 indexed month, address by, uint32 value);
    event IndexAgreed(uint256 indexed id, uint24 indexed month, uint32 value);
    event Paid(uint256 indexed id, uint256 indexed payment, uint8 step, uint24 period);
    event ReaderAdded(uint256 indexed id, uint256 indexed step, address by, address reader);
    event EndRequested(uint256 indexed id, address by);
    event Ended(uint256 indexed id);

    // ---- errors ----

    error NotAParty();
    error NotThePayer();
    error BadTerms();
    error TermsChanged();
    error OfferExpired();
    error WrongState(State state);
    error NoSuchStep();
    error NotDueYet(uint40 dueAt);
    error AlreadyAdjusted();
    error AfterTheEnd();
    error IndexNotProven(uint24 month);
    error IndexDisputed(uint24 month);
    error IndexNeedsAgreement(uint24 month);
    error AlreadySettled();
    error NoAmountYet();
    error NoToken();
    error BadReader();
    error ReaderAlreadyAdded();

    constructor(IndexRegistry registry) {
        REGISTRY = registry;
        SERIES_ID = registry.SERIES_ID();
    }

    // ---- propose and sign ----

    /// @notice Offer an agreement to the other party. Nothing is active until they sign.
    /// @param amount the starting amount, encrypted on your device for this contract
    function propose(Terms calldata terms, uve_uint64 calldata amount)
        external
        payable
        nonReentrant
        returns (uint256 id)
    {
        _checkTerms(terms);
        uint256 fee = quotePropose();
        _payFee(fee);

        // Nobody can see whether the amount is too large, so a too-large amount becomes zero, which the
        // other party sees before signing. This is what makes the overflow limit real.
        ve_uint64 given = _checked(amount);
        ve_uint64 base = _select(_le(given, MAX_BASE_AMOUNT), given, _encryptPublic(0));
        bytes32 handle = ve_uint64.unwrap(base);

        id = ++count;
        Agreement storage a = _agreements[id];
        a.state = State.Proposed;
        a.proposer = msg.sender;
        a.baseAmount = handle;
        a.terms = terms;

        // The other party must be able to read the amount before signing.
        _allowParties(handle, terms);

        emit Proposed(
            id, msg.sender, msg.sender == terms.payer ? terms.payee : terms.payer, termsHash(id)
        );
        _refund(fee);
    }

    /// @notice Sign an agreement that was offered to you.
    /// @param expected the terms hash you read, so you cannot sign something you did not see
    function sign(uint256 id, bytes32 expected) external {
        Agreement storage a = _agreements[id];
        _requireParty(a);
        if (a.state != State.Proposed) revert WrongState(a.state);
        if (msg.sender == a.proposer) revert NotAParty();
        if (termsHash(id) != expected) revert TermsChanged();
        if (block.timestamp >= a.terms.steps[0].dueAt) revert OfferExpired();

        // BLS drops old months from this API, so the starting index must be proven now, not later.
        (IndexRegistry.Status status,) = REGISTRY.entry(SERIES_ID, a.terms.baseMonth);
        if (status != IndexRegistry.Status.Published) revert IndexNotProven(a.terms.baseMonth);

        a.state = State.Active;
        a.signedAt = uint40(block.timestamp);
        emit Signed(id, msg.sender);
    }

    /// @notice Cancel an offer you made, or decline one made to you.
    function withdraw(uint256 id) external {
        Agreement storage a = _agreements[id];
        _requireParty(a);
        if (a.state != State.Proposed) revert WrongState(a.state);
        a.state = State.Withdrawn;
        emit Withdrawn(id, msg.sender);
    }

    /// @notice Covers this chain, this contract, the public terms and the encrypted amount.
    function termsHash(uint256 id) public view returns (bytes32) {
        Agreement storage a = _agreements[id];
        return keccak256(abi.encode(block.chainid, address(this), id, a.proposer, a.baseAmount, a.terms));
    }

    // ---- adjust ----

    /// @notice Work out the amount for a step whose date has come. Anyone may call this.
    /// @param step 1 for the first change
    function adjust(uint256 id, uint256 step) external payable nonReentrant {
        Agreement storage a = _agreements[id];
        if (a.state != State.Active && a.state != State.Ended) revert WrongState(a.state);
        if (step == 0 || step > a.terms.steps.length) revert NoSuchStep();
        if (_adjustments[id][step].madeAt != 0) revert AlreadyAdjusted();

        Step memory s = a.terms.steps[step - 1];
        if (block.timestamp < s.dueAt) revert NotDueYet(s.dueAt);
        // A change that fell due before the end can still be worked out afterwards.
        if (a.endedAt != 0 && s.dueAt >= a.endedAt) revert AfterTheEnd();

        Adjustment memory r;
        (r.indexNow, r.source) = indexFor(id, s.indexMonth);
        (r.indexBase, r.baseSource) = indexFor(id, a.terms.baseMonth);
        (r.multiplier, r.divisor) = limitedRatio(r.indexNow, r.indexBase, s.floorPpm, s.capPpm);
        r.madeAt = uint40(block.timestamp);

        uint256 fee = quoteAdjust();
        _payFee(fee);
        ve_uint64 amount = _mul(ve_uint64.wrap(a.baseAmount), r.multiplier);
        amount = _div(_add(amount, uint64(r.divisor / 2)), r.divisor);
        r.amount = ve_uint64.unwrap(amount);

        _adjustments[id][step] = r;
        if (step > a.currentStep) a.currentStep = uint8(step);
        _allowParties(r.amount, a.terms);

        emit Adjusted(id, step, r.indexNow, r.indexBase, r.multiplier, r.divisor, r.source);
        _refund(fee);
    }

    /// @notice The fraction the amount is multiplied by, after the floor and cap.
    /// @dev Done on public numbers before the encrypted sum, which is cheaper and easy to check.
    ///      Both results fit in 24 bits, so amount x multiplier + divisor / 2 always fits in 64.
    function limitedRatio(uint32 indexNow, uint32 indexBase, uint32 floorPpm, uint32 capPpm)
        public
        pure
        returns (uint32 multiplier, uint32 divisor)
    {
        uint256 scaled = uint256(indexNow) * PPM;
        if (scaled < uint256(floorPpm) * indexBase) return (floorPpm, PPM);
        if (scaled > uint256(capPpm) * indexBase) return (capPpm, PPM);
        return (indexNow, indexBase);
    }

    /// @notice The index number this agreement uses for a month, and where it came from.
    ///         Reverts instead of guessing.
    function indexFor(uint256 id, uint24 month) public view returns (uint32 value, IndexSource source) {
        IndexRegistry.Status status;
        (status, value) = _proven(month);
        if (status == IndexRegistry.Status.Published) return (value, IndexSource.Proven);

        value = _agreedIndex[id][month];
        if (value != 0) return (value, IndexSource.AgreedByBoth);
        if (status == IndexRegistry.Status.Unknown) revert IndexNotProven(month);
        if (status == IndexRegistry.Status.Disputed) revert IndexDisputed(month);

        // Proven to be unpublished, so the rule both parties signed decides.
        MissingMonthRule rule = _agreements[id].terms.missingMonthRule;
        if (rule == MissingMonthRule.PreviousMonth) {
            value = _latestBefore(month, _agreements[id].terms.baseMonth);
            if (value != 0) return (value, IndexSource.PreviousMonth);
        } else if (rule == MissingMonthRule.NeighbourMean) {
            value = _neighbourMean(month);
            if (value != 0) return (value, IndexSource.NeighbourMean);
        }
        revert IndexNeedsAgreement(month);
    }

    function _proven(uint24 month) private view returns (IndexRegistry.Status status, uint32 value) {
        IndexRegistry.Entry memory e;
        (status, e) = REGISTRY.entry(SERIES_ID, month);
        value = e.value;
    }

    /// @dev Walks back over months proven to be unpublished. Stops at a month nobody has proven.
    function _latestBefore(uint24 month, uint24 baseMonth) private view returns (uint32) {
        while (month > baseMonth) {
            month = _previous(month);
            (IndexRegistry.Status status, uint32 value) = _proven(month);
            if (status == IndexRegistry.Status.Published) return value;
            if (status == IndexRegistry.Status.Unknown) revert IndexNotProven(month);
            if (status == IndexRegistry.Status.Disputed) return 0;
        }
        return 0;
    }

    /// @dev Square root of the product, rounded to the nearest thousandth.
    function _neighbourMean(uint24 month) private view returns (uint32) {
        (IndexRegistry.Status s1, uint32 v1) = _proven(_previous(month));
        (IndexRegistry.Status s2, uint32 v2) = _proven(_next(month));
        if (s1 == IndexRegistry.Status.Unknown) revert IndexNotProven(_previous(month));
        if (s2 == IndexRegistry.Status.Unknown) revert IndexNotProven(_next(month));
        if (s1 != IndexRegistry.Status.Published || s2 != IndexRegistry.Status.Published) return 0;
        uint256 product = uint256(v1) * v2;
        uint256 root = Math.sqrt(product);
        return uint32(product - root * root > root ? root + 1 : root);
    }

    function _previous(uint24 month) private pure returns (uint24) {
        return month % 100 == 1 ? month - 89 : month - 1;
    }

    function _next(uint24 month) private pure returns (uint24) {
        return month % 100 == 12 ? month + 89 : month + 1;
    }

    /// @notice When a month has no proven number, both parties can enter the same one. It applies to this
    ///         agreement only and is always shown as agreed, not proven. A proven number always wins until the
    ///         step is adjusted. This also keeps an agreement alive if BLS or Primus ever stops working.
    function agreeIndex(uint256 id, uint24 month, uint32 value) external {
        Agreement storage a = _agreements[id];
        _requireParty(a);
        if (a.state != State.Active && a.state != State.Ended) revert WrongState(a.state);
        if (value == 0 || value > REGISTRY.MAX_VALUE() || !_isMonth(month)) revert BadTerms();
        if (_agreedIndex[id][month] != 0) revert AlreadySettled();
        (IndexRegistry.Status status,) = _proven(month);
        if (status == IndexRegistry.Status.Published) revert AlreadySettled();

        _offers[id][month][msg.sender] = value;
        emit IndexOffered(id, month, msg.sender, value);
        address other = msg.sender == a.terms.payer ? a.terms.payee : a.terms.payer;
        if (_offers[id][month][other] == value) {
            _agreedIndex[id][month] = value;
            emit IndexAgreed(id, month, value);
        }
    }

    // ---- pay ----

    /// @notice Pay the current amount with a confidential token and check, while encrypted, that it was covered.
    ///         First allow this contract as an operator on the token.
    /// @dev Pays the latest amount already worked out. If a due change is still waiting, the public `step`
    ///      shows it. All of msg.value goes to Primus as FHE fee credit for the payer, any surplus included.
    ///      Primus allows one fee charge per transaction, so the token must not charge again when we call it.
    function pay(uint256 id, uint24 period) external payable nonReentrant returns (uint256 index) {
        Agreement storage a = _agreements[id];
        if (a.state != State.Active && a.state != State.Ended) revert WrongState(a.state);
        if (msg.sender != a.terms.payer) revert NotThePayer();
        if (a.terms.token == address(0)) revert NoToken();
        if (!_isMonth(period)) revert BadTerms();

        bytes32 due = amountAt(id, a.currentStep);
        FHE_EXECUTOR.chargeFee{value: msg.value}(msg.sender);
        _allowThisTransaction(due, a.terms.token);
        bytes32 moved =
            IConfidentialToken(a.terms.token).confidentialTransferFrom(a.terms.payer, a.terms.payee, due);
        bytes32 covered = ve_bool.unwrap(_ge(ve_uint64.wrap(moved), ve_uint64.wrap(due)));
        _allowParties(moved, a.terms);
        _allowParties(covered, a.terms);

        index = _payments[id].length;
        _payments[id].push(
            Payment({
                amount: moved,
                covered: covered,
                paidAt: uint40(block.timestamp),
                period: period,
                step: a.currentStep
            })
        );
        emit Paid(id, index, a.currentStep, period);
    }

    // ---- share ----

    /// @notice Let one address, such as an accountant or a court, read one amount. This cannot be undone.
    /// @param step 0 for the starting amount
    function addReader(uint256 id, uint256 step, address reader) external {
        Agreement storage a = _agreements[id];
        _requireParty(a);
        if (a.state != State.Active && a.state != State.Ended) revert WrongState(a.state);
        if (reader == address(0) || reader == a.terms.payer || reader == a.terms.payee) revert BadReader();
        if (_readers[id][step][msg.sender] != address(0)) revert ReaderAlreadyAdded();
        _readers[id][step][msg.sender] = reader;
        _allow(amountAt(id, step), reader);
        emit ReaderAdded(id, step, msg.sender, reader);
    }

    // ---- end ----

    /// @notice Ends when both parties have asked, or by itself on the agreed end date.
    function requestEnd(uint256 id) external {
        Agreement storage a = _agreements[id];
        _requireParty(a);
        if (_stateNow(a) != State.Active) revert WrongState(_stateNow(a));
        if (msg.sender == a.terms.payer) a.payerWantsEnd = true;
        else a.payeeWantsEnd = true;
        emit EndRequested(id, msg.sender);
        if (a.payerWantsEnd && a.payeeWantsEnd) {
            a.state = State.Ended;
            a.endedAt = uint40(block.timestamp);
            emit Ended(id);
        }
    }

    // ---- read ----

    function agreement(uint256 id) external view returns (Agreement memory a) {
        a = _agreements[id];
        a.state = _stateNow(_agreements[id]);
        if (a.state == State.Ended && a.endedAt == 0) a.endedAt = a.terms.endsAt;
    }

    /// @dev Reaching the end date needs no transaction, so the stored state can lag behind.
    function _stateNow(Agreement storage a) private view returns (State) {
        uint40 end = a.terms.endsAt;
        return a.state == State.Active && end != 0 && block.timestamp >= end ? State.Ended : a.state;
    }

    function adjustment(uint256 id, uint256 step) external view returns (Adjustment memory) {
        return _adjustments[id][step];
    }

    function payments(uint256 id) external view returns (Payment[] memory) {
        return _payments[id];
    }

    function readerOf(uint256 id, uint256 step, address party) external view returns (address) {
        return _readers[id][step][party];
    }

    function indexOffer(uint256 id, uint24 month, address party) external view returns (uint32) {
        return _offers[id][month][party];
    }

    /// @notice The encrypted amount for a step. Step 0 is the starting amount.
    function amountAt(uint256 id, uint256 step) public view returns (bytes32 handle) {
        handle = step == 0 ? _agreements[id].baseAmount : _adjustments[id][step].amount;
        if (handle == 0) revert NoAmountYet();
    }

    function quotePropose() public view returns (uint256) {
        uint256[OPS] memory n;
        (n[OP_CHECK], n[OP_LE], n[OP_PUBLIC], n[OP_SELECT]) = (1, 1, 1, 1);
        return _price(n);
    }

    function quoteAdjust() public view returns (uint256) {
        uint256[OPS] memory n;
        (n[OP_MUL], n[OP_ADD], n[OP_DIV]) = (1, 1, 1);
        return _price(n);
    }

    /// @param tokenFee what the token's own transfer costs
    function quotePay(uint256 tokenFee) external view returns (uint256) {
        uint256[OPS] memory n;
        n[OP_GE] = 1;
        return _price(n) + tokenFee;
    }

    // ---- checks ----

    function _requireParty(Agreement storage a) private view {
        if (msg.sender != a.terms.payer && msg.sender != a.terms.payee) revert NotAParty();
    }

    function _allowParties(bytes32 handle, Terms memory t) private {
        _allow(handle, address(this));
        _allow(handle, t.payer);
        _allow(handle, t.payee);
    }

    function _checkTerms(Terms calldata t) private view {
        if (msg.sender != t.payer && msg.sender != t.payee) revert NotAParty();
        uint256 n = t.steps.length;
        if (
            t.payer == t.payee || t.payer == address(0) || t.payee == address(0) || n == 0 || n > MAX_STEPS
                || !_isMonth(t.baseMonth) || t.decimals > 18 || t.currency == 0
                || (t.token != address(0) && t.token.code.length == 0)
        ) revert BadTerms();

        uint40 lastDue = uint40(block.timestamp);
        uint24 lastMonth = t.baseMonth;
        for (uint256 i; i < n; ++i) {
            Step calldata s = t.steps[i];
            if (
                s.dueAt <= lastDue || s.indexMonth <= lastMonth || !_isMonth(s.indexMonth)
                    || s.floorPpm > s.capPpm || s.capPpm == 0 || s.capPpm > MAX_CAP_PPM
            ) revert BadTerms();
            (lastDue, lastMonth) = (s.dueAt, s.indexMonth);
        }
        if (t.endsAt != 0 && t.endsAt <= lastDue) revert BadTerms();
    }

    function _isMonth(uint24 month) private pure returns (bool) {
        uint24 m = month % 100;
        return month >= 191301 && month <= 999912 && m >= 1 && m <= 12;
    }
}
