# Feedback for Primus

Things we ran into while building on zkTLS and FHETransform, 24 and 25 December 2026. Offered in the hope that they help.

## What worked well

- App ID proofs of a public page: 7 to 8 seconds each, and right the first time.
- FHE on BNB Testnet: once a request reached the chain, the machines answered every one within about 4 seconds.
- Several encrypted values can be opened with one request. Gas was 744,000 for one value and 1,365,000 for fourteen.

## What we would fix

1. **The FHE relayer on BNB Testnet had no gas.** `sdk.encrypt` (fhetransform-sdk 0.4.7) failed every time, with `insufficient funds for gas`. The same request sent from our own wallet worked. A documented way to send it yourself would remove this single point of failure.
2. **App ID proofs are refused by Primus's own testnet verifiers.** `zktls-core-sdk` 0.3.9 signs with `0x5Ed3176045F68617B0958a61ac1868875C98C14d`. The verifier on BNB Testnet (`0xBc074EbE6D39A97Fb35726832300a950e2D94324`) trusts only an older key and answered `Invalid signature` to a real proof. Sepolia, Base Sepolia and Polygon Amoy also list only the older key.
3. **A secret from the Developer Hub was one digit short.** It looks like a leading zero is dropped.
4. **Request headers are not signed.** A proof shows an empty `header` even when headers were sent, so a contract cannot rule out a misleading `Host` header.
5. **The FHE SDK prints decrypted amounts** at its normal log level, and keeps the opening key in browser storage.
6. **`zktls-core-sdk` 0.3.9 and `network-core-sdk` 0.1.19 do not start after a clean install**, because `tslib` is listed only as a development dependency.
7. **`@primuslabs/fhe-contracts` is described in the docs but was not on npm.** We used `nc97-fhe-contracts` as a reference, which has no entry for chain 97 and falls back to local addresses without an error.

How we worked around the first two and the fifth is in [ARCHITECTURE.md](ARCHITECTURE.md).
