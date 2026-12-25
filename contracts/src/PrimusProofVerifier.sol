// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {
    IPrimusZKTLS,
    Attestation,
    AttNetworkResponseResolve
} from "@primuslabs/zktls-contracts/src/IPrimusZKTLS.sol";

/// @title Checks that a proof was signed by Primus
/// @notice Does the same check as Primus's own verifier contract, but trusts one fixed key and has no owner.
/// @dev Why not Primus's own: on 25 December 2026 its BNB Testnet verifier still trusted only an old key, while
///      its current SDK signs with a new one, which its mainnet verifiers trust. If Primus changes keys again,
///      proofs signed with the new key are refused here and a new registry is needed. Agreements do not get
///      stuck: both parties can still agree on a number.
contract PrimusProofVerifier is IPrimusZKTLS {
    address public immutable ATTESTOR;

    error NotSignedByPrimus();

    constructor(address attestor) {
        require(attestor != address(0), "no attestor");
        ATTESTOR = attestor;
    }

    function verifyAttestation(Attestation calldata a) external view {
        if (a.signatures.length != 1) revert NotSignedByPrimus();
        (address signer, ECDSA.RecoverError e,) = ECDSA.tryRecover(encodeAttestation(a), a.signatures[0]);
        if (e != ECDSA.RecoverError.NoError || signer != ATTESTOR) revert NotSignedByPrimus();
    }

    /// @notice The hash Primus signs. The strings are joined with nothing between them, so the registry must
    ///         also check each one exactly.
    function encodeAttestation(Attestation calldata a) public pure returns (bytes32) {
        return keccak256(
            abi.encodePacked(
                a.recipient,
                keccak256(abi.encodePacked(a.request.url, a.request.header, a.request.method, a.request.body)),
                _fields(a.reponseResolve),
                a.data,
                a.attConditions,
                a.timestamp,
                a.additionParams
            )
        );
    }

    function _fields(AttNetworkResponseResolve[] calldata r) private pure returns (bytes32) {
        bytes memory all;
        for (uint256 i; i < r.length; ++i) {
            all = abi.encodePacked(all, r[i].keyName, r[i].parseType, r[i].parsePath);
        }
        return keccak256(all);
    }
}
