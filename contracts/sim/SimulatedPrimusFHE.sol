// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {OpPrice} from "../src/PrimusFHE.sol";

/// @title LOCAL SIMULATION ONLY. Nothing here is encrypted.
/// @notice Stands in for Primus's access contract and FHE executor on a local chain. Values are kept as
///         plain numbers that anyone running the chain can read. It copies the rules that matter for
///         testing our contracts: who may use a value, one fee charge per transaction, prices per
///         operation, plain divisors only, and 64-bit wrap-around.
contract SimulatedAccess {
    address public immutable executor;
    mapping(bytes32 => mapping(address => bool)) private _persistent;

    error SenderNotAllowed(address sender);

    constructor(address executor_) {
        executor = executor_;
    }

    function accessPolicy(bytes32 handle, address account, uint8 permission) external {
        if (msg.sender != executor && !isAllowed(handle, msg.sender)) revert SenderNotAllowed(msg.sender);
        if (permission == 1) {
            bytes32 slot = keccak256(abi.encode(handle, account));
            assembly {
                tstore(slot, 1)
            }
        } else {
            _persistent[handle][account] = true;
        }
    }

    function isAllowed(bytes32 handle, address account) public view returns (bool ok) {
        bytes32 slot = keccak256(abi.encode(handle, account));
        assembly {
            ok := tload(slot)
        }
        return ok || _persistent[handle][account];
    }
}

contract SimulatedExecutor {
    SimulatedAccess public immutable access;
    mapping(bytes32 => uint256) private _plain;
    mapping(bytes32 => uint8) private _type;
    mapping(bytes32 => bool) private _exists;
    mapping(address => uint256) public credit;
    uint256 private _nonce;

    uint256 private transient _charged;
    address private transient _payer;

    error UnauthorizedFeeUser();
    error UserAlreadyInitializedInTx();
    error UserNotInitializedInTx();
    error ZeroAmount();
    error InsufficientBalance();
    error IsNotScalar();
    error IncompatibleTypes();
    error NotAllowed(bytes32 handle, address account);
    error InvalidHandleSignature(bytes32 handle, address user);
    error DivisionByZero();

    constructor(address access_) {
        access = SimulatedAccess(access_);
    }

    /// @dev Testnet prices on 24 December 2026.
    function price(uint8 op) public pure returns (uint256) {
        if (op >= 1 && op <= 4) return 0.000108 ether;
        if (op >= 5 && op <= 7) return 0.000027 ether;
        if (op == 8) return 0.0000045 ether;
        if (op == 9 || op == 10) return 0.000009 ether;
        if (op >= 11 && op <= 14) return 0.000072 ether;
        if (op == 15) return 0.000036 ether;
        return 0;
    }

    function getAllOpPrices() external pure returns (OpPrice[] memory list) {
        list = new OpPrice[](19);
        for (uint8 i; i < 19; ++i) {
            list[i] = OpPrice(i, i == 18 ? 0.0000045 ether : price(i));
        }
    }

    function chargeFee(address user) external payable {
        if (msg.value == 0) revert ZeroAmount();
        if (user != tx.origin) revert UnauthorizedFeeUser();
        if (_payer != address(0)) revert UserAlreadyInitializedInTx();
        _payer = user;
        credit[user] += msg.value;
    }

    // ---- LOCAL SIMULATION of encrypting and decrypting ----

    /// @notice Build the input a real app would get from Primus. The "encrypted" data is the plain number.
    function simulateEncrypt(uint64 value, address user, address forContract, bytes32 salt)
        external
        pure
        returns (bytes32 handle, bytes memory data)
    {
        data = abi.encode(value, salt);
        handle = _inputHandle(data, user, forContract);
    }

    /// @notice Read a value as `reader`. Fails, as the real key holders would, without access.
    function simulateDecrypt(bytes32 handle, address reader) external view returns (uint256) {
        if (!access.isAllowed(handle, reader)) revert NotAllowed(handle, reader);
        return _plain[handle];
    }

    function _inputHandle(bytes memory data, address user, address forContract) private pure returns (bytes32) {
        return keccak256(abi.encode("LOCAL SIMULATION input", data, user, forContract));
    }

    // ---- operations ----

    function verifyAttestation(bytes32 inputHandle, address user, bytes calldata data, uint8 inputType)
        external
        returns (bytes32)
    {
        if (_inputHandle(data, user, msg.sender) != inputHandle) revert InvalidHandleSignature(inputHandle, user);
        (uint64 value,) = abi.decode(data, (uint64, bytes32));
        return _make(value, inputType);
    }

    function trivialEncrypt(uint256 value, uint8 toType) external returns (bytes32) {
        return _make(value, toType);
    }

    function fheAdd(bytes32 l, bytes32 r, bytes1 s) external returns (bytes32) {
        (uint64 a, uint64 b) = _two(l, r, s, 1);
        unchecked {
            return _make(a + b, 4);
        }
    }

    function fheSub(bytes32 l, bytes32 r, bytes1 s) external returns (bytes32) {
        (uint64 a, uint64 b) = _two(l, r, s, 2);
        unchecked {
            return _make(a - b, 4);
        }
    }

    function fheMul(bytes32 l, bytes32 r, bytes1 s) external returns (bytes32) {
        (uint64 a, uint64 b) = _two(l, r, s, 3);
        unchecked {
            return _make(a * b, 4);
        }
    }

    function fheDiv(bytes32 l, bytes32 r, bytes1 s) external returns (bytes32) {
        if (s != 0x01) revert IsNotScalar();
        (uint64 a, uint64 b) = _two(l, r, s, 4);
        if (b == 0) revert DivisionByZero();
        return _make(a / b, 4);
    }

    function fheGe(bytes32 l, bytes32 r, bytes1 s) external returns (bytes32) {
        (uint64 a, uint64 b) = _two(l, r, s, 11);
        return _make(a >= b ? 1 : 0, 0);
    }

    function fheLe(bytes32 l, bytes32 r, bytes1 s) external returns (bytes32) {
        (uint64 a, uint64 b) = _two(l, r, s, 13);
        return _make(a <= b ? 1 : 0, 0);
    }

    function fheIfThenElse(bytes32 c, bytes32 t, bytes32 f) external returns (bytes32) {
        _spend(15);
        return _make(_use(c, 0) == 1 ? _use(t, 4) : _use(f, 4), 4);
    }

    function _two(bytes32 l, bytes32 r, bytes1 s, uint8 op) private returns (uint64 a, uint64 b) {
        _spend(op);
        a = uint64(_use(l, 4));
        b = s == 0x01 ? uint64(uint256(r)) : uint64(_use(r, 4));
    }

    function _use(bytes32 h, uint8 t) private view returns (uint256) {
        if (!access.isAllowed(h, msg.sender)) revert NotAllowed(h, msg.sender);
        if (!_exists[h] || _type[h] != t) revert IncompatibleTypes();
        return _plain[h];
    }

    function _spend(uint8 op) private {
        if (_payer == address(0)) revert UserNotInitializedInTx();
        uint256 p = price(op);
        if (credit[_payer] < p) revert InsufficientBalance();
        credit[_payer] -= p;
    }

    function _make(uint256 value, uint8 t) private returns (bytes32 h) {
        h = keccak256(abi.encode("LOCAL SIMULATION value", ++_nonce, block.chainid));
        (_plain[h], _type[h], _exists[h]) = (value, t, true);
        access.accessPolicy(h, msg.sender, 1);
    }
}
