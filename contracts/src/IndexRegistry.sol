// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {IPrimusZKTLS, Attestation} from "@primuslabs/zktls-contracts/src/IPrimusZKTLS.sol";

interface IEncodeAttestation {
    function encodeAttestation(Attestation calldata attestation) external view returns (bytes32);
}

/// @title Index numbers proven to come from the publisher's own API
/// @notice Anyone can submit a proof. Nobody, including whoever deployed this, can type in a number.
///         A proof shows what the BLS API returned at that time. It does not show the index is fair.
contract IndexRegistry {
    enum Status {
        Unknown, // no proof submitted yet
        Published, // one proven value
        NotPublished, // BLS listed the month without a value
        Disputed // valid proofs disagree
    }

    struct Entry {
        uint32 value; // thousandths of an index point, 336.040 is 336040
        uint32 otherValue; // the second value, when two proofs disagree
        uint40 valueFirstSeen; // earliest time a proof showed `value`
        uint40 missingLastSeen; // latest time a proof showed no value
        address attestor;
        bytes32 proof; // hash that the attestor signed
    }

    /// @notice CPI-U, US city average, all items, not seasonally adjusted.
    string public constant SERIES = "CUUR0000SA0";
    string public constant SOURCE_URL = "https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0";
    bytes32 public constant SERIES_ID = keccak256(bytes(SERIES));

    /// @notice Seven digits, so that amounts multiplied by an index cannot overflow.
    uint32 public constant MAX_VALUE = 9_999_999;
    uint256 private constant MAX_ROW = 999;
    uint256 private constant CLOCK_TOLERANCE = 10 minutes;

    /// @notice Decides whose signature counts. See PrimusProofVerifier.
    IPrimusZKTLS public immutable VERIFIER;

    mapping(bytes32 series => mapping(uint24 month => Entry)) private _entries;

    event ValueProven(
        bytes32 indexed series, uint24 indexed month, uint32 value, uint40 attestedAt, address attestor, bytes32 proof
    );
    event NotPublishedProven(
        bytes32 indexed series, uint24 indexed month, uint40 attestedAt, address attestor, bytes32 proof
    );
    event Disputed(bytes32 indexed series, uint24 indexed month, uint32 value, uint32 otherValue);

    error WrongRequest();
    error BundledRequest();
    error WrongFields();
    error WrongConditions();
    error BadData();
    error BadMonth();
    error BadValue();
    error BadTime();

    constructor(IPrimusZKTLS verifier) {
        require(address(verifier).code.length != 0, "no verifier");
        VERIFIER = verifier;
    }

    // ---- read ----

    /// @param month year and month as one number, for example 202611
    function entry(bytes32 series, uint24 month) external view returns (Status, Entry memory) {
        Entry memory e = _entries[series][month];
        return (_status(e), e);
    }

    /// @dev Worked out from what every proof said, so the order proofs arrive in never matters.
    function _status(Entry memory e) private pure returns (Status) {
        if (e.otherValue != 0) return Status.Disputed;
        if (e.value != 0) {
            // A blank before the number means it was published late. A blank after it means it was withdrawn.
            return e.missingLastSeen > e.valueFirstSeen ? Status.Disputed : Status.Published;
        }
        return e.missingLastSeen != 0 ? Status.NotPublished : Status.Unknown;
    }

    // ---- write ----

    /// @notice Store what a Primus proof says about one month.
    /// @param a the proof
    /// @param row the position in the BLS list that all three of year, period and value were read from
    function submit(Attestation calldata a, uint256 row) external returns (uint24 month) {
        VERIFIER.verifyAttestation(a);
        _checkRequest(a);
        _checkFields(a, row);

        uint40 at = _attestedAt(a.timestamp);
        uint32 value;
        (month, value) = _parse(bytes(a.data));

        // Take the attestor from the signature. The list inside the proof is not signed.
        bytes32 proof = IEncodeAttestation(address(VERIFIER)).encodeAttestation(a);
        _record(month, value, at, ECDSA.recover(proof, a.signatures[0]), proof);
    }

    function _record(uint24 month, uint32 value, uint40 at, address attestor, bytes32 proof) private {
        Entry storage e = _entries[SERIES_ID][month];
        Status before = _status(e);

        if (value == 0) {
            if (at > e.missingLastSeen) {
                e.missingLastSeen = at;
                if (e.value == 0) (e.attestor, e.proof) = (attestor, proof);
                emit NotPublishedProven(SERIES_ID, month, at, attestor, proof);
            }
        } else if (e.value == 0) {
            (e.value, e.valueFirstSeen, e.attestor, e.proof) = (value, at, attestor, proof);
            emit ValueProven(SERIES_ID, month, value, at, attestor, proof);
        } else if (e.value == value) {
            if (at < e.valueFirstSeen) {
                (e.valueFirstSeen, e.attestor, e.proof) = (at, attestor, proof);
                emit ValueProven(SERIES_ID, month, value, at, attestor, proof);
            }
        } else if (e.otherValue == 0) {
            e.otherValue = value;
            emit ValueProven(SERIES_ID, month, value, at, attestor, proof);
        }

        if (before != Status.Disputed && _status(e) == Status.Disputed) {
            emit Disputed(SERIES_ID, month, e.value, e.otherValue);
        }
    }

    // ---- is this the request we agreed on? ----

    function _checkRequest(Attestation calldata a) private pure {
        // The signed hash joins these strings with no separator, so each one must match exactly.
        if (
            !_same(a.request.url, SOURCE_URL) || !_same(a.request.method, "GET") || bytes(a.request.header).length != 0
                || bytes(a.request.body).length != 0
        ) revert WrongRequest();

        // A proof can carry a second request, described only here, whose fields are merged into `data`.
        // That would let someone put their own server's number beside a genuine BLS request.
        if (
            !_same(a.additionParams, '{"algorithmType":"proxytls"}')
                && !_same(a.additionParams, '{"algorithmType":"mpctls"}')
        ) revert BundledRequest();
    }

    /// @dev Exactly four fields, with year, period and value all from the same row.
    function _checkFields(Attestation calldata a, uint256 row) private pure {
        if (a.reponseResolve.length != 4 || row > MAX_ROW) revert WrongFields();
        string memory r = string.concat("$.Results.series[0].data[", Strings.toString(row), "].");
        // The conditions, not the field list, decide which path fills which name in `data`. So a proof could
        // list this month's row and still show another month's number. Both must say the same thing.
        string memory conditions = string.concat(
            "[",
            _checkField(a, 0, "seriesID", "$.Results.series[0].seriesID"),
            ",",
            _checkField(a, 1, "year", string.concat(r, "year")),
            ",",
            _checkField(a, 2, "period", string.concat(r, "period")),
            ",",
            _checkField(a, 3, "value", string.concat(r, "value")),
            "]"
        );
        if (!_same(a.attConditions, conditions)) revert WrongConditions();
    }

    /// @return the condition Primus writes for a field that is shown as it is
    function _checkField(Attestation calldata a, uint256 i, string memory name, string memory path)
        private
        pure
        returns (string memory)
    {
        if (
            !_same(a.reponseResolve[i].keyName, name) || !_same(a.reponseResolve[i].parsePath, path)
                || bytes(a.reponseResolve[i].parseType).length != 0
        ) revert WrongFields();
        return string.concat('{"op":"REVEAL_STRING","field":"', path, '","reveal_id":"', name, '"}');
    }

    /// @dev Primus signs milliseconds.
    function _attestedAt(uint64 ms) private view returns (uint40) {
        uint256 s = uint256(ms) / 1000;
        if (s == 0 || s > block.timestamp + CLOCK_TOLERANCE) revert BadTime();
        return uint40(s);
    }

    // ---- read the data, strictly ----

    /// @dev Accepts one flat JSON object holding our four fields once each, in any order, as plain strings.
    ///      Primus may add "<field>.count":"1" beside each. Everything else is refused, not skipped.
    function _parse(bytes calldata d) private pure returns (uint24 month, uint32 value) {
        uint256 seen; // bits 0-3 fields, bits 4-7 their counts
        uint256 i = 1;
        uint256 year;
        if (d.length < 2 || d[0] != "{" || d[d.length - 1] != "}") revert BadData();

        while (true) {
            bytes calldata key;
            bytes calldata val;
            (key, i) = _quoted(d, i);
            if (d[i] != ":") revert BadData();
            (val, i) = _quoted(d, i + 1);

            uint256 bit = _fieldBit(key);
            if (seen & bit != 0) revert BadData();
            seen |= bit;

            if (bit == 1) {
                if (keccak256(val) != SERIES_ID) revert BadData();
            } else if (bit == 2) {
                year = _digits(val, 4);
            } else if (bit == 4) {
                month = _period(val);
            } else if (bit == 8) {
                value = _value(val);
            } else if (val.length != 1 || val[0] != "1") {
                revert BadData();
            }

            if (d[i] == "}") break;
            if (d[i] != ",") revert BadData();
            ++i;
        }
        if (i != d.length - 1 || seen & 15 != 15) revert BadData();
        if (year < 1913 || year > 9999) revert BadMonth();
        month += uint24(year * 100);
    }

    function _quoted(bytes calldata d, uint256 i) private pure returns (bytes calldata s, uint256 next) {
        if (i >= d.length || d[i] != '"') revert BadData();
        uint256 start = ++i;
        for (; i < d.length; ++i) {
            bytes1 c = d[i];
            if (c == "\\" || c < 0x20) revert BadData();
            if (c == '"') break;
        }
        if (i + 1 >= d.length) revert BadData();
        return (d[start:i], i + 1);
    }

    function _fieldBit(bytes calldata key) private pure returns (uint256) {
        bytes32 k = keccak256(key);
        if (k == keccak256("seriesID")) return 1;
        if (k == keccak256("year")) return 2;
        if (k == keccak256("period")) return 4;
        if (k == keccak256("value")) return 8;
        if (k == keccak256("seriesID.count")) return 16;
        if (k == keccak256("year.count")) return 32;
        if (k == keccak256("period.count")) return 64;
        if (k == keccak256("value.count")) return 128;
        revert BadData();
    }

    /// @dev "M01" to "M12". BLS also lists "M13", the yearly average, which is not a month.
    function _period(bytes calldata s) private pure returns (uint24) {
        if (s.length != 3 || s[0] != "M") revert BadMonth();
        uint256 m = _digits(s[1:], 2);
        if (m == 0 || m > 12) revert BadMonth();
        return uint24(m);
    }

    /// @dev "336.040" gives 336040. A single "-" gives 0, which means not published.
    function _value(bytes calldata s) private pure returns (uint32) {
        if (s.length == 1 && s[0] == "-") return 0;
        if (s.length < 5 || s.length > 8 || s[s.length - 4] != "." || (s[0] == "0" && s.length > 5)) {
            revert BadValue();
        }
        uint256 v = _digits(s[:s.length - 4], s.length - 4) * 1000 + _digits(s[s.length - 3:], 3);
        if (v == 0) revert BadValue();
        return uint32(v);
    }

    function _digits(bytes calldata s, uint256 length) private pure returns (uint256 n) {
        if (s.length != length) revert BadData();
        for (uint256 i; i < length; ++i) {
            uint8 c = uint8(s[i]);
            if (c < 48 || c > 57) revert BadData();
            n = n * 10 + (c - 48);
        }
    }

    function _same(string memory a, string memory b) private pure returns (bool) {
        return keccak256(bytes(a)) == keccak256(bytes(b));
    }
}
