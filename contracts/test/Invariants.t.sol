// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Base} from "./Base.t.sol";
import {IndexClause} from "../src/IndexClause.sol";
import {uve_uint64} from "../src/PrimusFHE.sol";

/// @dev Random people doing random things in a random order. The rules below must hold after every step.
contract InvariantsTest is Base {
    address[4] actors;
    uint64[] amounts; // what each agreement was really offered at, known only to this test
    mapping(uint256 => mapping(uint256 => bytes32)) seen;
    mapping(bytes32 => address) extraReader;
    uint256 public adjustedCount;
    uint256 public paidCount;
    uint256 public signedCount;

    function setUp() public override {
        super.setUp();
        actors = [tenant, landlord, stranger, auditor];
        vm.deal(auditor, 10 ether);
        amounts.push(0); // ids start at 1
        _prove("2026", "M11", "336.040");
        vm.prank(tenant);
        token.setOperator(address(clause), type(uint48).max);
        targetContract(address(this));
        bytes4[] memory s = new bytes4[](10);
        (s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9]) = (
            this.offer.selector,
            this.signOne.selector,
            this.proveOne.selector,
            this.adjustOne.selector,
            this.payOne.selector,
            this.fund.selector,
            this.share.selector,
            this.end.selector,
            this.settle.selector,
            this.wait_.selector
        );
        targetSelector(FuzzSelector(address(this), s));
    }

    function _id(uint256 n) internal view returns (uint256) {
        return clause.count() == 0 ? 0 : 1 + n % clause.count();
    }

    // ---- things people do ----

    function offer(uint64 amount, uint256 rule) external {
        if (block.timestamp >= DUE_1 || amounts.length > 6) return;
        IndexClause.Terms memory t = _terms();
        t.missingMonthRule = IndexClause.MissingMonthRule(rule % 3);
        t.steps[0].floorPpm = 900_000;
        amounts.push(uint64(bound(amount, 0, 2 ** 40 - 1)));
        uint256 id = _propose(t, amounts[amounts.length - 1]);
        if (rule % 5 != 0) {
            bytes32 h = clause.termsHash(id);
            vm.prank(tenant, tenant);
            clause.sign(id, h);
            ++signedCount;
        }
    }

    function signOne(uint256 n, uint256 who) external {
        uint256 id = _id(n);
        if (id == 0) return;
        bytes32 h = clause.termsHash(id);
        vm.prank(actors[who % 4], actors[who % 4]);
        try clause.sign(id, h) {} catch {}
    }

    function proveOne(uint256 which, uint256 value) external {
        string[3] memory v = [string("-"), "346.000", "351.250"];
        string[4] memory y = [string("2027"), "2027", "2027", "2028"];
        string[4] memory p = [string("M10"), "M11", "M12", "M11"];
        _prove(y[which % 4], p[which % 4], v[value % 20 == 0 ? 0 : value % 20 == 1 ? 2 : 1]);
    }

    /// @dev Tries every agreement and step from a random start, so that raises are common.
    function adjustOne(uint256 n, uint256 step, uint256 who) external {
        uint256 total = clause.count();
        address a = actors[who % 4];
        uint256 fee = clause.quoteAdjust();
        for (uint256 i; i < total * 2; ++i) {
            uint256 id = 1 + (n % total + i / 2) % total;
            uint256 k = 1 + (step % 2 + i) % 2;
            vm.prank(a, a);
            try clause.adjust{value: fee}(id, k) {
                require(seen[id][k] == 0, "adjusted twice");
                seen[id][k] = keccak256(abi.encode(clause.adjustment(id, k)));
                ++adjustedCount;
                return;
            } catch {}
        }
    }

    /// @dev Its own action: Primus allows one fee charge per transaction, and each action is one transaction.
    function fund(uint64 money) external {
        uint256 fee = token.quoteMint();
        vm.prank(tenant, tenant);
        token.mint{value: fee}(uint64(bound(money, 1, 2 ** 40 - 1)));
    }

    function payOne(uint256 n) external {
        uint256 id = _id(n);
        if (id == 0) return;
        uint256 fee = clause.quotePay(token.quoteTransfer());
        vm.prank(tenant, tenant);
        try clause.pay{value: fee}(id, 202701) {
            ++paidCount;
        } catch {}
    }

    function share(uint256 n, uint256 step, uint256 who) external {
        uint256 id = _id(n);
        if (id == 0) return;
        vm.prank(actors[who % 4]);
        try clause.addReader(id, step % 3, auditor) {
            extraReader[clause.amountAt(id, step % 3)] = auditor;
        } catch {}
    }

    function end(uint256 n, uint256 who) external {
        uint256 id = _id(n);
        if (id == 0) return;
        vm.prank(actors[who % 4]);
        try clause.requestEnd(id) {} catch {}
    }

    function settle(uint256 n, uint256 who, uint256 month, uint32 value) external {
        uint256 id = _id(n);
        if (id == 0) return;
        vm.prank(actors[who % 4]);
        try clause.agreeIndex(id, month % 2 == 0 ? 202711 : 202811, 340_000 + value % 2) {} catch {}
    }

    function wait_(uint256 time) external {
        vm.warp(block.timestamp + bound(time, 30 days, 250 days));
    }

    // ---- rules ----

    function invariant_everythingHolds() public view {
        for (uint256 id = 1; id <= clause.count(); ++id) {
            IndexClause.Agreement memory a = clause.agreement(id);
            assertEq(_read(a.baseAmount, tenant), amounts[id], "starting amount");
            _onlyPartiesRead(a.baseAmount);

            for (uint256 k = 1; k <= 2; ++k) {
                IndexClause.Adjustment memory r = clause.adjustment(id, k);
                if (r.madeAt == 0) continue;
                assertTrue(a.signedAt != 0, "nothing changes before signing");
                assertGe(r.madeAt, a.terms.steps[k - 1].dueAt, "never early");
                assertEq(keccak256(abi.encode(r)), seen[id][k], "a finished change never changes");
                assertEq(
                    _read(r.amount, landlord),
                    (uint256(amounts[id]) * r.multiplier * 2 + r.divisor) / (2 * uint256(r.divisor)),
                    "always from the starting amount"
                );
                assertGe(uint256(r.multiplier) * 1e6, uint256(a.terms.steps[k - 1].floorPpm) * r.divisor);
                assertLe(uint256(r.multiplier) * 1e6, uint256(a.terms.steps[k - 1].capPpm) * r.divisor);
                _onlyPartiesRead(r.amount);
            }
            IndexClause.Payment[] memory p = clause.payments(id);
            for (uint256 i; i < p.length; ++i) {
                uint256 due = _read(clause.amountAt(id, p[i].step), tenant);
                uint256 moved = _read(p[i].amount, tenant);
                assertTrue(moved == due || moved == 0, "all or nothing");
                assertEq(_read(p[i].covered, landlord), moved == due ? 1 : 0, "the check tells the truth");
                _onlyPartiesRead(p[i].covered);
            }
        }
        assertEq(address(clause).balance, 0, "the contract never keeps money");
        uint256 total;
        for (uint256 i; i < 4; ++i) {
            bytes32 b = token.confidentialBalanceOf(actors[i]);
            if (b != 0) total += _read(b, actors[i]);
        }
        assertEq(total, token.minted(), "no tokens appear or vanish");
    }

    function _onlyPartiesRead(bytes32 h) internal view {
        try fhe.simulateDecrypt(h, stranger) {
            revert("a stranger could read an amount");
        } catch {}
        if (extraReader[h] == auditor) return;
        try fhe.simulateDecrypt(h, auditor) {
            revert("someone nobody added could read an amount");
        } catch {}
    }

    /// @dev Totals over every run, so that a run where nothing succeeds cannot hide.
    function afterInvariant() public {
        string memory line = string.concat(
            vm.toString(signedCount), " ", vm.toString(adjustedCount), " ", vm.toString(paidCount)
        );
        vm.writeLine("cache/invariant-actions.txt", line);
    }

    /// @dev Guards against a test that passes because nothing ever happened.
    function test_theRandomActionsReallyDoThings() public {
        this.offer(200_000, 1);
        this.proveOne(1, 2);
        this.fund(500_000);
        vm.warp(DUE_1);
        this.adjustOne(0, 0, 2);
        this.payOne(0);
        assertEq(signedCount, 1);
        assertEq(adjustedCount, 1);
        assertEq(paidCount, 1);
        assertEq(_read(clause.payments(1)[0].covered, landlord), 1);
        invariant_everythingHolds();
    }
}
