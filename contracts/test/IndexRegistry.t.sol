// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Base} from "./Base.t.sol";
import {Attestation, AttNetworkResponseResolve} from "@primuslabs/zktls-contracts/src/IPrimusZKTLS.sol";
import {IndexRegistry} from "../src/IndexRegistry.sol";
import {IPrimusZKTLS} from "@primuslabs/zktls-contracts/src/IPrimusZKTLS.sol";
import {PrimusProofVerifier} from "../src/PrimusProofVerifier.sol";

contract IndexRegistryTest is Base {
    function _reject(Attestation memory a, bytes4 why) internal {
        _reject(a, 0, why);
    }

    function _reject(Attestation memory a, uint256 row, bytes4 why) internal {
        a = _signed(a);
        vm.expectRevert(why);
        registry.submit(a, row);
    }

    // ---- accepted ----

    function test_storesAProvenValue() public {
        vm.prank(stranger); // anyone may submit
        registry.submit(_signed(_draft("2026", "M11", "336.040", 0)), 0);
        (IndexRegistry.Status s, IndexRegistry.Entry memory e) = registry.entry(series, 202611);
        assertEq(uint8(s), uint8(IndexRegistry.Status.Published));
        assertEq(e.value, 336040);
        assertEq(e.valueFirstSeen, START);
        assertEq(e.attestor, vm.addr(ATTESTOR_KEY));
        assertTrue(e.proof != 0);
    }

    function test_unknownMonthIsUnknown() public view {
        assertEq(uint8(_status(202611)), uint8(IndexRegistry.Status.Unknown));
    }

    function test_rowMayBeAnywhereInTheList() public {
        registry.submit(_signed(_draft("2025", "M11", "324.122", 12)), 12);
        assertEq(uint8(_status(202511)), uint8(IndexRegistry.Status.Published));
    }

    function test_acceptsPrimusCountFieldsInAnyOrder() public {
        Attestation memory a = _draft("2026", "M11", "336.040", 0);
        a.data = '{"value.count":"1","period":"M11","seriesID":"CUUR0000SA0","period.count":"1","value":"336.040",'
            '"year.count":"1","year":"2026","seriesID.count":"1"}';
        registry.submit(_signed(a), 0);
        assertEq(uint8(_status(202611)), uint8(IndexRegistry.Status.Published));
    }

    function test_acceptsTheOtherProofMethod() public {
        Attestation memory a = _draft("2026", "M11", "336.040", 0);
        a.additionParams = '{"algorithmType":"mpctls"}';
        registry.submit(_signed(a), 0);
        assertEq(uint8(_status(202611)), uint8(IndexRegistry.Status.Published));
    }

    // ---- wrong source ----

    function test_rejectsOtherUrls() public {
        string[8] memory urls = [
            "https://api.bls.gov.example.com/publicAPI/v1/timeseries/data/CUUR0000SA0", // other host
            "http://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0", // not https
            "https://api.bls.gov/publicAPI/v1/timeseries/data/CUSR0000SA0", // seasonally adjusted
            "https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0E", // energy only
            "https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0?x=1",
            "https://api.bls.gov/publicAPI/v2/timeseries/data/CUUR0000SA0",
            "https://api.bls.gov/publicAPI/v1/timeseries/data/cuur0000sa0",
            ""
        ];
        for (uint256 i; i < urls.length; ++i) {
            Attestation memory a = _draft("2026", "M11", "336.040", 0);
            a.request.url = urls[i];
            _reject(a, IndexRegistry.WrongRequest.selector);
        }
    }

    function test_rejectsOtherMethodHeaderAndBody() public {
        Attestation memory a = _draft("2026", "M11", "336.040", 0);
        a.request.method = "POST";
        _reject(a, IndexRegistry.WrongRequest.selector);

        a = _draft("2026", "M11", "336.040", 0);
        a.request.header = '{"Host":"example.com"}';
        _reject(a, IndexRegistry.WrongRequest.selector);

        a = _draft("2026", "M11", "336.040", 0);
        a.request.body = "x";
        _reject(a, IndexRegistry.WrongRequest.selector);
    }

    /// @dev The signed hash joins url, header, method and body with nothing between them, so a proof can be
    ///      re-cut without breaking the signature. It must still be refused.
    function test_rejectsARecutRequestThatKeepsAValidSignature() public {
        Attestation memory a = _signed(_draft("2026", "M11", "336.040", 0));
        a.request.url = "https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA";
        a.request.header = "0";
        IPrimusZKTLS(registry.VERIFIER()).verifyAttestation(a); // still valid to Primus
        vm.expectRevert(IndexRegistry.WrongRequest.selector);
        registry.submit(a, 0);
    }

    /// @dev A second request, to the attacker's own server, hidden in additionParams.
    function test_rejectsABundledSecondRequest() public {
        Attestation memory a = _draft("2026", "M11", "999.999", 0);
        a.additionParams = '{"algorithmType":"proxytls","requests[1].url":"https://evil.example/cpi",'
            '"requests[1].method":"GET","reponseResolves[1][0].keyName":"value","reponseResolves[1][0].parsePath":"$.v"}';
        _reject(a, IndexRegistry.BundledRequest.selector);
        a.additionParams = "";
        _reject(a, IndexRegistry.BundledRequest.selector);
    }

    function test_rejectsAnotherSeriesInTheData() public {
        Attestation memory a = _draft("2026", "M11", "336.040", 0);
        a.data = _data("CUSR0000SA0", "2026", "M11", "336.040");
        _reject(a, IndexRegistry.BadData.selector);
    }

    // ---- wrong signer ----

    function test_rejectsAnUnknownSigner() public {
        Attestation memory a = _sign(_draft("2026", "M11", "336.040", 0), 0xBAD);
        vm.expectRevert(PrimusProofVerifier.NotSignedByPrimus.selector);
        registry.submit(a, 0);
    }

    function test_rejectsDataChangedAfterSigning() public {
        Attestation memory a = _signed(_draft("2026", "M11", "336.040", 0));
        a.data = _data("CUUR0000SA0", "2026", "M11", "336.041");
        vm.expectRevert(PrimusProofVerifier.NotSignedByPrimus.selector);
        registry.submit(a, 0);
    }

    /// @dev The attestor list is not covered by the signature, so it must not be believed.
    function test_attestorComesFromTheSignatureNotTheList() public {
        Attestation memory a = _signed(_draft("2026", "M11", "336.040", 0));
        a.attestors[0].attestorAddr = stranger;
        registry.submit(a, 0);
        (, IndexRegistry.Entry memory e) = registry.entry(series, 202611);
        assertEq(e.attestor, vm.addr(ATTESTOR_KEY));
    }

    // ---- value from another row than its date ----

    function test_rejectsFieldsFromDifferentRows() public {
        for (uint256 i = 1; i < 4; ++i) {
            Attestation memory a = _draft("2026", "M11", "336.040", 0);
            string[4] memory f = ["seriesID", "year", "period", "value"];
            a.reponseResolve[i].parsePath = _path(1, f[i]);
            _reject(a, IndexRegistry.WrongFields.selector);
        }
    }

    /// @dev The field list says row 0 throughout, but the conditions take the number from row 12.
    function test_rejectsANumberSwappedInThroughTheConditions() public {
        Attestation memory a = _draft("2026", "M11", "324.122", 0);
        a.attConditions = _conditions(_path(0, "year"), _path(0, "period"), _path(12, "value"));
        _reject(a, IndexRegistry.WrongConditions.selector);

        string[3] memory bad = [
            "", // none
            '[{"op":"REVEAL_STRING","field":"$.Results.series[0].seriesID","reveal_id":"seriesID"}]', // too few
            '[{"op":"SHA256","field":"$.Results.series[0].data[0].value","reveal_id":"value"}]' // a fingerprint
        ];
        for (uint256 i; i < bad.length; ++i) {
            a.attConditions = bad[i];
            _reject(a, IndexRegistry.WrongConditions.selector);
        }
    }

    function test_rejectsARowNumberThatDoesNotMatch() public {
        _reject(_draft("2026", "M11", "336.040", 0), 1, IndexRegistry.WrongFields.selector);
        _reject(_draft("2026", "M11", "336.040", 1000), 1000, IndexRegistry.WrongFields.selector);
    }

    function test_rejectsRenamedExtraOrMissingFields() public {
        Attestation memory a = _draft("2026", "M11", "336.040", 0);
        a.reponseResolve[3].keyName = "Value";
        _reject(a, IndexRegistry.WrongFields.selector);

        a = _draft("2026", "M11", "336.040", 0);
        a.reponseResolve[3].parseType = "html";
        _reject(a, IndexRegistry.WrongFields.selector);

        // the value labelled as the year, and the year as the value
        a = _draft("2026", "M11", "336.040", 0);
        (a.reponseResolve[1].parsePath, a.reponseResolve[3].parsePath) = (_path(0, "value"), _path(0, "year"));
        _reject(a, IndexRegistry.WrongFields.selector);

        a = _draft("2026", "M11", "336.040", 0);
        AttNetworkResponseResolve[] memory five = new AttNetworkResponseResolve[](5);
        for (uint256 i; i < 4; ++i) {
            five[i] = a.reponseResolve[i];
        }
        five[4] = five[3];
        a.reponseResolve = five;
        _reject(a, IndexRegistry.WrongFields.selector);

        AttNetworkResponseResolve[] memory three = new AttNetworkResponseResolve[](3);
        for (uint256 i; i < 3; ++i) {
            three[i] = five[i];
        }
        a.reponseResolve = three;
        _reject(a, IndexRegistry.WrongFields.selector);
    }

    // ---- strict reading ----

    function test_rejectsBadData() public {
        string[17] memory bad = [
            "",
            "{",
            "{}",
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11"}', // no value
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":"336.040","value":"999.999"}', // twice
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":"336.040","extra":"1"}',
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":"336.040","value.count":"2"}',
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":"336.040"} ',
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":"336.040"}}',
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":"336.040",}',
            '{"seriesID":"CUUR0000SA0" "year":"2026","period":"M11","value":"336.040"}',
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":336.040}', // number, not text
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":"336.0\\u0034"}', // escape
            '{"seriesID":"CUUR0000SA0","year":"26","period":"M11","value":"336.040"}',
            '{"seriesID":"CUUR0000SA0","year":"20a6","period":"M11","value":"336.040"}',
            '{"seriesID":"CUUR0000SA0","year":"2026","period":"M11","value":"336.040',
            '["seriesID","CUUR0000SA0"]'
        ];
        for (uint256 i; i < bad.length; ++i) {
            Attestation memory a = _draft("2026", "M11", "336.040", 0);
            a.data = bad[i];
            _reject(a, IndexRegistry.BadData.selector);
        }
    }

    function test_rejectsPeriodsThatAreNotMonths() public {
        string[7] memory bad = ["M13", "M00", "M99", "S01", "A01", "M1", "M011"];
        for (uint256 i; i < bad.length; ++i) {
            _reject(_draft("2026", bad[i], "336.040", 0), IndexRegistry.BadMonth.selector);
        }
        _reject(_draft("1912", "M11", "336.040", 0), IndexRegistry.BadMonth.selector);
    }

    function test_rejectsOddValues() public {
        string[9] memory bad =
            ["336", "336.04", "336.0400", "36040", "12345.678", "0336.040", "0.000", "--", ".336"];
        for (uint256 i; i < bad.length; ++i) {
            _reject(_draft("2026", "M11", bad[i], 0), IndexRegistry.BadValue.selector);
        }
        _reject(_draft("2026", "M11", "3a6.040", 0), IndexRegistry.BadData.selector);
        _reject(_draft("2026", "M11", "-36.040", 0), IndexRegistry.BadData.selector);
    }

    function test_rejectsProofsFromTheFutureOrWithNoTime() public {
        Attestation memory a = _draft("2026", "M11", "336.040", 0);
        a.timestamp = uint64(block.timestamp + 11 minutes) * 1000;
        _reject(a, IndexRegistry.BadTime.selector);
        a.timestamp = 0;
        _reject(a, IndexRegistry.BadTime.selector);
    }

    // ---- replays, missing months, disagreements ----

    function test_replayChangesNothing() public {
        Attestation memory a = _signed(_draft("2026", "M11", "336.040", 0));
        registry.submit(a, 0);
        (, IndexRegistry.Entry memory first) = registry.entry(series, 202611);
        vm.warp(START + 30 days);
        vm.recordLogs();
        registry.submit(a, 0);
        assertEq(vm.getRecordedLogs().length, 0);
        (, IndexRegistry.Entry memory second) = registry.entry(series, 202611);
        assertEq(keccak256(abi.encode(first)), keccak256(abi.encode(second)));
    }

    function test_october2025IsNotPublishedAndNeverANumber() public {
        _prove("2025", "M10", "-");
        (IndexRegistry.Status s, IndexRegistry.Entry memory e) = registry.entry(series, 202510);
        assertEq(uint8(s), uint8(IndexRegistry.Status.NotPublished));
        assertEq(e.value, 0);
    }

    function test_twoDifferentValuesAreADispute() public {
        _prove("2026", "M11", "336.040");
        vm.expectEmit(address(registry));
        emit IndexRegistry.Disputed(series, 202611, 336040, 336041);
        _prove("2026", "M11", "336.041");
        (IndexRegistry.Status s, IndexRegistry.Entry memory e) = registry.entry(series, 202611);
        assertEq(uint8(s), uint8(IndexRegistry.Status.Disputed));
        assertEq(e.value, 336040, "the first value is never overwritten");
        assertEq(e.otherValue, 336041);

        _prove("2026", "M11", "336.040"); // repeating one side does not settle it
        assertEq(uint8(_status(202611)), uint8(IndexRegistry.Status.Disputed));
    }

    function test_publishedLateIsFineButWithdrawnIsADispute() public {
        _proveAt("2025", "M10", "-", START - 10 days);
        _proveAt("2025", "M10", "325.000", START - 5 days);
        assertEq(uint8(_status(202510)), uint8(IndexRegistry.Status.Published));
        _proveAt("2025", "M10", "-", START - 1 days);
        assertEq(uint8(_status(202510)), uint8(IndexRegistry.Status.Disputed));
    }

    /// @dev Whoever submits first must not gain anything.
    function testFuzz_orderOfProofsNeverChangesTheStatus(uint8[4] memory kinds, uint32[4] memory ages, uint256 swap)
        public
    {
        string[3] memory values = ["-", "325.000", "325.001"];
        for (uint256 i; i < 4; ++i) {
            _proveAt("2025", "M10", values[kinds[i] % 3], START - 1 - (ages[i] % 1000));
        }
        // same proofs, shuffled, for a second registry
        IndexRegistry second = new IndexRegistry(registry.VERIFIER());
        uint256[4] memory order = [uint256(0), 1, 2, 3];
        for (uint256 i = 3; i > 0; --i) {
            uint256 j = swap % (i + 1);
            swap /= (i + 1);
            (order[i], order[j]) = (order[j], order[i]);
        }
        for (uint256 i; i < 4; ++i) {
            Attestation memory a = _draft("2025", "M10", values[kinds[order[i]] % 3], 0);
            a.timestamp = uint64(START - 1 - (ages[order[i]] % 1000)) * 1000;
            second.submit(_signed(a), 0);
        }
        (IndexRegistry.Status s2,) = second.entry(series, 202510);
        assertEq(uint8(_status(202510)), uint8(s2));
    }

    /// @dev Every number BLS could print is read back exactly.
    function testFuzz_readsEveryValueExactly(uint32 raw, uint16 y, uint8 m) public {
        uint256 v = bound(raw, 1, registry.MAX_VALUE());
        uint256 year = bound(y, 1913, 9999);
        uint256 month = bound(m, 1, 12);
        string memory text = string.concat(vm.toString(v / 1000), ".", _pad(v % 1000, 3));
        _prove(vm.toString(year), string.concat("M", _pad(month, 2)), text);
        (, IndexRegistry.Entry memory e) = registry.entry(series, uint24(year * 100 + month));
        assertEq(e.value, v);
    }

    /// @dev Anything too short to hold the four fields is refused, whatever it contains.
    function testFuzz_shortDataIsRefused(bytes memory junk) public {
        vm.assume(junk.length < 71);
        Attestation memory a = _draft("2026", "M11", "336.040", 0);
        a.data = string(junk);
        a = _signed(a);
        vm.expectRevert();
        registry.submit(a, 0);
    }

    /// @dev Change up to three characters of good data. Either it is refused, or what was stored writes back
    ///      to exactly the same text. Nothing is ever skipped or repaired.
    function testFuzz_whateverIsAcceptedIsExactlyWellFormed(uint256[3] memory at, bytes3 with_, uint8 n) public {
        bytes memory d = bytes(_data("CUUR0000SA0", "2026", "M11", "336.040"));
        for (uint256 i; i < 1 + n % 3; ++i) {
            // half the time a digit, so that some changes are accepted
            bytes1 c = uint8(with_[i]) % 2 == 0 ? bytes1(48 + uint8(with_[i]) % 10) : with_[i];
            d[at[i] % d.length] = c;
        }
        Attestation memory a = _draft("2026", "M11", "336.040", 0);
        a.data = string(d);
        a = _signed(a);
        try registry.submit(a, 0) returns (uint24 month) {
            (, IndexRegistry.Entry memory e) = registry.entry(series, month);
            string memory again = _data(
                "CUUR0000SA0",
                vm.toString(uint256(month / 100)),
                string.concat("M", _pad(month % 100, 2)),
                string.concat(vm.toString(uint256(e.value / 1000)), ".", _pad(e.value % 1000, 3))
            );
            assertEq(string(d), again);
        } catch {}
    }

    function _pad(uint256 n, uint256 width) internal pure returns (string memory s) {
        s = vm.toString(n);
        while (bytes(s).length < width) {
            s = string.concat("0", s);
        }
    }
}
