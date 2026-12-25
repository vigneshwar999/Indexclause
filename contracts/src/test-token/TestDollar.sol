// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {PrimusFHE, ve_uint64, ve_bool} from "../PrimusFHE.sol";

/// @title A confidential token with no value, for trying out payments on a test network
/// @notice Anyone can mint. Balances and transfer amounts are encrypted.
/// @dev Uses the same function names as Primus's confidential token, for the parts we need. Primus's own
///      tokens charge the FHE fee themselves unless their owner registers the caller, and Primus allows only
///      one charge per transaction. So they cannot be used with IndexClause until Primus registers it.
contract TestDollar is PrimusFHE {
    string public constant name = "Test Dollar (no value)";
    string public constant symbol = "tUSD";
    uint8 public constant decimals = 2;
    uint64 public constant MAX_MINT = 2 ** 40 - 1;

    /// @notice The only contract whose calls do not pay the fee again. It has already charged the payer.
    address public immutable CLAUSE;

    uint64 public minted;
    mapping(address => bytes32) private _balances;
    mapping(address => mapping(address => uint48)) private _operators;

    event ConfidentialTransfer(address indexed from, address indexed to, bytes32 indexed amount);
    event OperatorSet(address indexed holder, address indexed operator, uint48 until);
    event Minted(address indexed to, uint64 amount);

    error NotOperator();
    error NoBalance();
    error NotAllowedToUseAmount();
    error MintTooLarge();

    constructor(address clause) {
        CLAUSE = clause;
    }

    /// @notice Mint yourself test money. The minted amount is public.
    function mint(uint64 amount) external payable {
        if (amount == 0 || amount > MAX_MINT || minted > type(uint64).max - amount) revert MintTooLarge();
        minted += amount;
        FHE_EXECUTOR.chargeFee{value: msg.value}(msg.sender);
        _credit(msg.sender, _encryptPublic(amount));
        emit Minted(msg.sender, amount);
    }

    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp <= _operators[holder][spender];
    }

    function confidentialBalanceOf(address account) external view returns (bytes32) {
        return _balances[account];
    }

    /// @notice Moves the full amount, or an encrypted zero if the balance is too small. Never a part of it.
    function confidentialTransferFrom(address from, address to, bytes32 amount)
        external
        payable
        returns (bytes32 moved)
    {
        if (!isOperator(from, msg.sender)) revert NotOperator();
        if (!FHE_ACCESS.isAllowed(amount, msg.sender)) revert NotAllowedToUseAmount();
        if (_balances[from] == 0) revert NoBalance();
        if (msg.sender != CLAUSE) FHE_EXECUTOR.chargeFee{value: msg.value}(msg.sender);

        ve_uint64 balance = ve_uint64.wrap(_balances[from]);
        ve_uint64 asked = ve_uint64.wrap(amount);
        ve_uint64 sent = _select(_ge(balance, asked), asked, _encryptPublic(0));
        _store(from, _sub(balance, sent));
        _credit(to, sent);

        moved = ve_uint64.unwrap(sent);
        _allow(moved, address(this));
        _allow(moved, from);
        _allow(moved, to);
        _allowThisTransaction(moved, msg.sender);
        emit ConfidentialTransfer(from, to, moved);
    }

    function quoteTransfer() external view returns (uint256) {
        uint256[OPS] memory n;
        (n[OP_GE], n[OP_PUBLIC], n[OP_SELECT], n[OP_SUB], n[OP_ADD]) = (1, 1, 1, 1, 1);
        return _price(n);
    }

    function quoteMint() external view returns (uint256) {
        uint256[OPS] memory n;
        (n[OP_PUBLIC], n[OP_ADD]) = (1, 1);
        return _price(n);
    }

    function _credit(address to, ve_uint64 amount) private {
        _store(to, _balances[to] == 0 ? amount : _add(ve_uint64.wrap(_balances[to]), amount));
    }

    function _store(address account, ve_uint64 balance) private {
        bytes32 h = ve_uint64.unwrap(balance);
        _balances[account] = h;
        _allow(h, address(this));
        _allow(h, account);
    }
}
