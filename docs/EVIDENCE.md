# Evidence

Every claim we make, with something you can open. BNB Testnet, 25 December 2026. Amounts are made up.

## Proofs and numbers

| Claim | Evidence |
|---|---|
| Primus proved CPI for November 2025 (324.122) | [Recorded on the chain](https://testnet.bscscan.com/tx/0x3e8eae9de7044d060e92d95714b4f992c0c238363e4fc4fad25b4148c09c2201), [raw proof](../tools/proof/proof-2025-M11.json) |
| ... November 2026 (336.040) | [Recorded](https://testnet.bscscan.com/tx/0x372aff21ea310c36657e36c82e2dc873200bce6b04fa39edee663507b1dbad63), [raw proof](../tools/proof/proof-2026-M11.json) |
| ... October 2026 (337.511), by the monthly job's script | [Recorded](https://testnet.bscscan.com/tx/0x1d61cbfd2399665fdf4e719737e08f6b52f80f995f9dc1f20ba00c431e49e3e9), [raw proof](../tools/proof/proof-2026-M10.json) |
| October 2025, which BLS never published, is stored as "not published" | [Recorded](https://testnet.bscscan.com/tx/0xf77a2111f34c332c6935860b5afd94589d71fd20b33b33b5f70ad24595c18bf7), [raw proof](../tools/proof/proof-2025-M10.json) |
| Forged proofs are refused | [Tests](../contracts/test/PrimusProofVerifier.t.sol), and free calls to the live registry: [TESTNET_RUN.md](TESTNET_RUN.md) |

## The example agreement, No. 2

| Step | Transaction |
|---|---|
| The landlord offers, with the amount encrypted | [0xe86136e4…](https://testnet.bscscan.com/tx/0xe86136e4a3907a829fa13e5007f0101c05c1a5f6282c219ac73e3d9810144ddd) |
| The tenant opens the amount before signing | [0xa58b1b4b…](https://testnet.bscscan.com/tx/0xa58b1b4b880226c41c37608e44b48b9628abf77838f8b560b14ceea3301bb99c) |
| The tenant signs | [0xc63d6ff9…](https://testnet.bscscan.com/tx/0xc63d6ff94d801050181bf95c38f0ecab16df7175af124ba66bb340f5f153eb5e) |
| The raise, calculated on the encrypted amount | [0xf4efcb61…](https://testnet.bscscan.com/tx/0xf4efcb61af5036adedbe22ac6868c4adb90c58d9aed215791a359727fe5eba77) |
| The tenant opens the new amount | [0x46e82b74…](https://testnet.bscscan.com/tx/0x46e82b74d72e2f0a20e5d8d55914287e943a76331c6cc34c3e191504a4307186) |
| The tenant pays | [0x181d8703…](https://testnet.bscscan.com/tx/0x181d8703bc0db1cb444d45de4e76ca0ff9aa616d7996df2639a19023e2c6903d) |
| The landlord opens the encrypted answer: it was enough | [0x6ec765ba…](https://testnet.bscscan.com/tx/0x6ec765ba58c7b3def7cc51271767bfc67129cf0035cd3d897b58ff233026e8be) |

Decrypted new amount: 2,073.54. The same sum in plain numbers: 2,000.00 x 336.040 / 324.122 = 2,073.54.

## The website

| Claim | Evidence |
|---|---|
| Paying and sharing work through the website | [Payment](https://testnet.bscscan.com/tx/0xfde5c4eb3b85d1235596678a25683904ade3ecfa17f5a8078dc2782b16541f08), [sharing](https://testnet.bscscan.com/tx/0x4eb5e7fefe22fbab64d79e6ee481234ca4410c9d3910bdd2442664c1de2f9afd), on the test agreement No. 1 |
| Real encrypted amounts open in Chrome, and no amount leaves the browser | [Output](review/website-run.txt), [test](../web/test/browser/real-run.mjs). The wallet was a stand-in, not MetaMask |
| 40 browser tests pass | [Output](review/browser-tests.txt), [review](UI_REVIEW.md) |

## The contracts

| Claim | Evidence |
|---|---|
| 82 tests pass, and 24 of 24 faults put in on purpose are caught | [Output](../contracts/evidence) |
| The published source matches the live contracts | [IndexClause](https://repo.sourcify.dev/97/0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818), [IndexRegistry](https://repo.sourcify.dev/97/0xC5f27D10f755610903A5695d913723A5e7f744c0), [PrimusProofVerifier](https://repo.sourcify.dev/97/0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D), [TestDollar](https://repo.sourcify.dev/97/0xD67DD30A2067d3D935c599fed2AB179dFaC466B0) |
| We found no other project that does this (25 December 2026) | [PRIOR_ART.md](PRIOR_ART.md) |

## Not proven

No outside audit, no real wallet extension tried, and only Chrome was tested. More in [what this does not prove](../README.md#what-it-does-not-prove).
