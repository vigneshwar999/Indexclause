# Contracts

Written 25 December 2026. Tested locally, and **run for real on BNB Testnet with real BLS proofs and real encryption**: [TESTNET_RUN.md](TESTNET_RUN.md), run 3. The source of all four contracts is published on Sourcify and matches the live code.

| Contract | Job |
|---|---|
| [`PrimusProofVerifier`](../contracts/src/PrimusProofVerifier.sol) | Checks that Primus signed a proof. One fixed key, no owner |
| [`IndexRegistry`](../contracts/src/IndexRegistry.sol) | Stores proven index numbers. Anyone can submit a proof, nobody can type a number |
| [`IndexClause`](../contracts/src/IndexClause.sol) | The agreements: offer, sign, adjust, pay, share, end |
| [`PrimusFHE`](../contracts/src/PrimusFHE.sol) | The few encrypted operations we use. Refuses unknown chains |
| [`TestDollar`](../contracts/src/test-token/TestDollar.sol) | A worthless confidential token for trying payments |

No owner, no upgrades, no fee of our own.

## Addresses on BNB Testnet

| Contract | Address | Published source |
|---|---|---|
| PrimusProofVerifier | [`0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D`](https://testnet.bscscan.com/address/0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D) | [source](https://repo.sourcify.dev/97/0x3c9aB4be2366d1D6EED4566eebdd50F7DC28690D) |
| IndexRegistry | [`0xC5f27D10f755610903A5695d913723A5e7f744c0`](https://testnet.bscscan.com/address/0xC5f27D10f755610903A5695d913723A5e7f744c0) | [source](https://repo.sourcify.dev/97/0xC5f27D10f755610903A5695d913723A5e7f744c0) |
| IndexClause | [`0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818`](https://testnet.bscscan.com/address/0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818) | [source](https://repo.sourcify.dev/97/0xECac9f742Ca0653b3fFF2D7E550E49dFBa225818) |
| TestDollar | [`0xD67DD30A2067d3D935c599fed2AB179dFaC466B0`](https://testnet.bscscan.com/address/0xD67DD30A2067d3D935c599fed2AB179dFaC466B0) | [source](https://repo.sourcify.dev/97/0xD67DD30A2067d3D935c599fed2AB179dFaC466B0) |

Published on 25 December 2026. Sourcify calls each a "match": it rebuilt the same code. It cannot call it an "exact match", because our build leaves out the optional fingerprint of the source files.

## Run it

In `contracts`, with Node 20 or newer. npm cannot load packages from a folder with a very long path on Windows.

```powershell
npm ci --ignore-scripts
```
```powershell
npm test
```
```powershell
npm run build; npm run story
```
```powershell
npm run test:fork
```

`story` plays an agreement from offer to payment on a private chain. `test:fork` needs internet.

## The sum

`new amount = starting amount × index now ÷ index at the start`, always from the starting amount, rounded to the nearest cent, with exact halves rounded up.

Checked by hand with real BLS numbers, November 2025 = 324.122 and November 2026 = 336.040, starting amount 2,000.00:

| Step | Value |
|---|---|
| 200,000 × 336,040 | 67,208,000,000 |
| add half the divisor (324,122 ÷ 2 = 162,061) | 67,208,162,061 |
| divide by 324,122 and drop the rest | 207,354 |
| Result | **2,073.54** (+3.68%) |

**No overflow.** The amount is under 2^40 and the multiplier under 2^24, so the product plus half the divisor stays under 2^64. Nobody can see whether an encrypted amount is too large, so the contract swaps a too-large one for zero. The other party sees that before signing.

## Rules worth knowing

**Four deliberate changes:**

| Rule | Why |
|---|---|
| Floor and cap are set for each date, as a share of the **starting** amount | "5% a year" means 105% on the first date and 110.25% on the second. One overall cap would have blocked later years |
| Our own verifier, not Primus's | Primus's BNB Testnet verifier trusts only an old signing key. On 25 December it refused our real BLS proof, and ours accepted it |
| Both parties can agree on a number for any month with no proven one | Otherwise a closed API or a new Primus key would freeze an agreement for good. It is always shown as agreed, not proven, and a proven number wins |
| A test token exists (`TestDollar`) | Checking a payment needs a token to pay with. It has no value and is for test networks only |

**Four gaps we filled:**

| Rule | Why |
|---|---|
| A blank followed by a number means published late. A number followed by a blank is a dispute | The result does not depend on who submits first |
| An offer expires on its first date | Nobody can sign into a rise that has already happened |
| Payments move the full amount or nothing | The check is encrypted, so outsiders see only that a payment was tried |
| A finished change stays, even if its month is disputed later | The app must show a warning |

## Attacks found and blocked

- **A second request hidden in a proof.** Primus proofs can carry a second web request whose fields are merged into the same data. Someone could attach their own server's number to a genuine BLS request. The registry accepts only proofs whose extra field names the proof method and nothing else.
- **Re-cut text.** Primus signs its strings joined with nothing between them, so text can move from one field to the next without breaking the signature. Every field must match exactly.
- **A number swapped in through the conditions.** A separate text in the proof decides which path fills which name. A proof could list November's row and show another month's number. My first version did not check that text. It must now match exactly.
- **A false attestor list.** The list inside a proof is not signed. The registry reads the signer from the signature.

## Test results

Raw output: [`contracts/evidence`](../contracts/evidence).

| Check | Result |
|---|---|
| Unit, fuzz (2,000 tries each) and attack tests | 81 passed, including four genuine Primus proofs, three of them ours from BLS |
| Random sequences | 64 runs, 5,120 actions, including 102 raises and 275 payments. Every rule held |
| Against a copy of Primus's real BNB Testnet contracts | 5 passed |
| Contracts broken on purpose | 24 of 24 noticed by the tests. One slipped through at first, so I added a test for it |
| Line coverage of `src` | 98.9% (443 of 448 lines), 96.0% of branches (121 of 126). Measured with a build made for coverage |

On the copy of BNB Testnet, the signer that vouches for encrypted amounts and the one that signs index proofs are test keys. Access, fees, prices and signature checks are Primus's real code. The encrypted sums themselves run on Primus's machines, so no test here proves them. The [real testnet run](TESTNET_RUN.md) does, for one example.

Gas on that copy: offer 0.68 million, adjust 0.54 million, pay 0.78 million. Primus's fees today: 0.000108, 0.000324 and at most 0.000396 test BNB.

### Slither 0.11.6

29 results on the final code. None needed a code change. Style notes were left out.

| Finding | Severity it gives | Why it stays |
|---|---|---|
| Joined text can collide (2) | High | True, and Primus's design. The hash must match theirs. The registry checks every field exactly, and a test re-cuts a signed proof and is refused |
| Calls before the state is saved (3) | High | Slither does not recognise the new-style re-entry guard on `adjust`. Two tests call back in and are refused. The test token calls only Primus's contracts |
| `msg.value` in a function that takes no money (2) | High | Those two helpers are unused in the test token. In `IndexClause`, only paid functions call them |
| Variables not set (4) | Medium | They start at zero on purpose |
| Exact comparison (2) | Medium | They ask "is this empty?" |
| Ignored result (2) | Medium | We need only the first part of those answers |
| Block time used (8) | Low | Dates are days apart, so a few seconds do not matter |
| Events after calls (3), harmless re-entry (2) | Low | The calls go to Primus's contracts, or are guarded |
| No zero check (1) | Low | Test token only |

## Limits

- **Contract wallets cannot make offers, adjust or pay.** Primus takes its fee only from the wallet that sent the transaction, so a company multisig cannot use this yet.
- **Primus's own confidential tokens will not work for payments yet.** They charge the fee themselves, and Primus allows one charge per transaction. The token's owner would have to register our contract.
- **The payment token must be trusted.** It gets to use the amount during a payment, so a bad token could leak it. The app must offer known tokens only.
- "One reader per party" is a guard against mistakes, not a wall. Either party can share an amount outside this contract, just as they could read it aloud.
- If one amount leaks, the others follow from the public ratios.
- The local simulator keeps amounts as plain numbers.
- **Proofs do not show request headers.** Primus's SDK adds one to every request, yet genuine proofs show an empty header. Someone could send BLS's network a misleading `Host` header, and we would not see it. I tried five, and every one was refused, but that does not prove it is impossible. Primus should sign the headers.
- The registry's format rules match seven genuine Primus proofs, and three real BLS proofs of our own. If BLS or Primus changes its format, new proofs are refused and a new registry is needed.
