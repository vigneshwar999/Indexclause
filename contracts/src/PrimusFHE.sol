// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @dev Handles that point at encrypted values. The chain stores only the handle, never the value.
type ve_uint64 is bytes32;
type ve_bool is bytes32;

/// @dev An encrypted number fresh from someone's device, not checked yet.
struct uve_uint64 {
    bytes32 handle;
    bytes data;
}

struct OpPrice {
    uint8 op;
    uint256 price;
}

/// @dev Only the functions we call. Matches FHEExecutor v0.1.2, read from the live BNB Testnet contract.
interface IFHEExecutor {
    function chargeFee(address user) external payable;
    function getAllOpPrices() external view returns (OpPrice[] memory list);
    function verifyAttestation(bytes32 inputHandle, address user, bytes calldata inputData, uint8 inputType)
        external
        returns (bytes32);
    function trivialEncrypt(uint256 value, uint8 toType) external returns (bytes32);
    function fheAdd(bytes32 lhs, bytes32 rhs, bytes1 scalar) external returns (bytes32);
    function fheSub(bytes32 lhs, bytes32 rhs, bytes1 scalar) external returns (bytes32);
    function fheMul(bytes32 lhs, bytes32 rhs, bytes1 scalar) external returns (bytes32);
    function fheDiv(bytes32 lhs, bytes32 rhs, bytes1 scalar) external returns (bytes32);
    function fheGe(bytes32 lhs, bytes32 rhs, bytes1 scalar) external returns (bytes32);
    function fheLe(bytes32 lhs, bytes32 rhs, bytes1 scalar) external returns (bytes32);
    function fheIfThenElse(bytes32 control, bytes32 ifTrue, bytes32 ifFalse) external returns (bytes32);
}

interface IFHEAccess {
    function accessPolicy(bytes32 handle, address account, uint8 permission) external;
    function isAllowed(bytes32 handle, address account) external view returns (bool);
}

/// @title The small part of Primus FHE that IndexClause needs
/// @notice Written by us because Primus's current Solidity package is not on npm, and the older one that is
///         falls back to local test addresses on BNB Testnet. This one reverts on any chain it does not know.
/// @dev BNB mainnet is left out on purpose.
abstract contract PrimusFHE {
    IFHEExecutor public immutable FHE_EXECUTOR;
    IFHEAccess public immutable FHE_ACCESS;

    uint8 internal constant TYPE_UINT64 = 4;

    uint8 internal constant OP_ADD = 1;
    uint8 internal constant OP_SUB = 2;
    uint8 internal constant OP_MUL = 3;
    uint8 internal constant OP_DIV = 4;
    uint8 internal constant OP_GE = 11;
    uint8 internal constant OP_LE = 13;
    uint8 internal constant OP_SELECT = 15;
    uint8 internal constant OP_PUBLIC = 16; // free on 24 Dec 2026, counted in case that changes
    uint8 internal constant OP_CHECK = 17; // same
    uint256 internal constant OPS = 18;

    uint8 private constant PERSISTENT = 0;
    uint8 private constant TRANSIENT = 1;
    bytes1 private constant ENCRYPTED = 0x00;
    bytes1 private constant PLAIN = 0x01;

    error UnsupportedChain(uint256 chainId);
    error FeeTooLow(uint256 sent, uint256 needed);
    error RefundFailed();

    constructor() {
        if (block.chainid == 97) {
            FHE_ACCESS = IFHEAccess(0x73d8e6Aa72DFD64ADcdF388411A6EE3F3CFa98B5);
            FHE_EXECUTOR = IFHEExecutor(0xfA1f2CF8B46BA9D0FCa7b6AD484dc69E4A0E1ceb);
        } else if (block.chainid == 31337) {
            // Primus's documented local addresses. In this project they hold our simulator, not real FHE.
            FHE_ACCESS = IFHEAccess(0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512);
            FHE_EXECUTOR = IFHEExecutor(0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9);
        } else {
            revert UnsupportedChain(block.chainid);
        }
    }

    // ---- fees ----

    /// @dev Primus allows one fee charge per transaction, more than zero, for the wallet that sent it.
    ///      Primus never refunds a surplus, so we pass on only what is needed and return the rest ourselves.
    function _payFee(uint256 needed) internal {
        if (msg.value < needed) revert FeeTooLow(msg.value, needed);
        FHE_EXECUTOR.chargeFee{value: needed}(msg.sender);
    }

    function _refund(uint256 used) internal {
        uint256 left = msg.value - used;
        if (left == 0) return;
        (bool ok,) = msg.sender.call{value: left}("");
        if (!ok) revert RefundFailed();
    }

    /// @dev `counts[op]` is how many times each operation runs.
    function _price(uint256[OPS] memory counts) internal view returns (uint256 total) {
        OpPrice[] memory prices = FHE_EXECUTOR.getAllOpPrices();
        for (uint256 i; i < prices.length; ++i) {
            if (prices[i].op < OPS) total += prices[i].price * counts[prices[i].op];
        }
    }

    // ---- values ----

    /// @dev Proves the number was encrypted by msg.sender for this contract, then accepts it.
    function _checked(uve_uint64 calldata input) internal returns (ve_uint64) {
        return ve_uint64.wrap(FHE_EXECUTOR.verifyAttestation(input.handle, msg.sender, input.data, TYPE_UINT64));
    }

    function _encryptPublic(uint64 value) internal returns (ve_uint64) {
        return ve_uint64.wrap(FHE_EXECUTOR.trivialEncrypt(value, TYPE_UINT64));
    }

    function _add(ve_uint64 a, uint64 b) internal returns (ve_uint64) {
        return ve_uint64.wrap(FHE_EXECUTOR.fheAdd(ve_uint64.unwrap(a), bytes32(uint256(b)), PLAIN));
    }

    function _add(ve_uint64 a, ve_uint64 b) internal returns (ve_uint64) {
        return ve_uint64.wrap(FHE_EXECUTOR.fheAdd(ve_uint64.unwrap(a), ve_uint64.unwrap(b), ENCRYPTED));
    }

    function _sub(ve_uint64 a, ve_uint64 b) internal returns (ve_uint64) {
        return ve_uint64.wrap(FHE_EXECUTOR.fheSub(ve_uint64.unwrap(a), ve_uint64.unwrap(b), ENCRYPTED));
    }

    function _mul(ve_uint64 a, uint64 b) internal returns (ve_uint64) {
        return ve_uint64.wrap(FHE_EXECUTOR.fheMul(ve_uint64.unwrap(a), bytes32(uint256(b)), PLAIN));
    }

    function _div(ve_uint64 a, uint64 b) internal returns (ve_uint64) {
        return ve_uint64.wrap(FHE_EXECUTOR.fheDiv(ve_uint64.unwrap(a), bytes32(uint256(b)), PLAIN));
    }

    function _ge(ve_uint64 a, ve_uint64 b) internal returns (ve_bool) {
        return ve_bool.wrap(FHE_EXECUTOR.fheGe(ve_uint64.unwrap(a), ve_uint64.unwrap(b), ENCRYPTED));
    }

    function _le(ve_uint64 a, uint64 b) internal returns (ve_bool) {
        return ve_bool.wrap(FHE_EXECUTOR.fheLe(ve_uint64.unwrap(a), bytes32(uint256(b)), PLAIN));
    }

    function _select(ve_bool c, ve_uint64 a, ve_uint64 b) internal returns (ve_uint64) {
        return ve_uint64.wrap(
            FHE_EXECUTOR.fheIfThenElse(ve_bool.unwrap(c), ve_uint64.unwrap(a), ve_uint64.unwrap(b))
        );
    }

    // ---- access. There is no way to take it back. ----

    function _allow(bytes32 handle, address account) internal {
        FHE_ACCESS.accessPolicy(handle, account, PERSISTENT);
    }

    function _allowThisTransaction(bytes32 handle, address account) internal {
        FHE_ACCESS.accessPolicy(handle, account, TRANSIENT);
    }
}
