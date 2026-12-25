# How it is built

```mermaid
flowchart TB
  BLS["BLS website<br/>official CPI number"] -->|read over TLS| Z["Primus zkTLS<br/>signs what it saw"]
  Z -->|signed proof| R["IndexRegistry<br/>checks and stores the number"]
  V["PrimusProofVerifier<br/>trusts one Primus key"] --- R
  L["Landlord's device<br/>encrypts the amount"] -->|encrypted amount| C["IndexClause<br/>the agreement"]
  R -->|public numbers| C
  C <-->|encrypted sum| F["Primus FHE<br/>multiply, add, divide"]
  F -->|sealed answer| P["Tenant's or landlord's browser<br/>opens it"]
  R -->|public| A["Anyone<br/>checks the raise"]
  C -->|public, amount hidden| A
```

## Who does what

| Part | Job | Trusts |
|---|---|---|
| [`IndexRegistry`](../contracts/src/IndexRegistry.sol) | Accepts a number only from a Primus proof of one exact BLS address, with series, year, month and value from the same row. Anyone can submit. Nobody can type a number | `PrimusProofVerifier` |
| [`PrimusProofVerifier`](../contracts/src/PrimusProofVerifier.sol) | Checks one signature against one fixed key | Primus's proof key |
| [`IndexClause`](../contracts/src/IndexClause.sol) | Offers, signatures, raises, payments, sharing. If a month has no proof, both parties can agree on a number, always marked as not proven. No owner, no upgrades | The registry and Primus FHE |
| [Primus FHE](https://fhetransform.primuslabs.xyz/docs/) | Does the encrypted sum, keeps the access list, helps the right person open a value | Primus's machines and key holders |
| [Website](../web) | Reads the chain directly from the browser. Has no server of its own that sees data | Public BNB Testnet nodes |

## One raise, step by step

1. The landlord encrypts the starting amount on their own device and offers the agreement. Primus vouches that the encrypted value is well formed.
2. The tenant opens the amount, and signs. The contract refuses a signature until the starting index is proven.
3. Someone gets a Primus proof of the new month and submits it. The registry checks it.
4. On the agreed date, anyone can trigger the raise. The contract applies the public floor and cap to the ratio first, then does `amount x index now / index at the start` on the encrypted amount, always from the starting amount, rounded to the nearest cent.
5. Either party opens the result in their browser. The browser makes a one-time key, signs a permit with the wallet, sends one request, and joins the sealed answers of at least two Primus key holders. The key and the amounts stay in memory only.

## Choices worth knowing

- **Our own proof checker.** Primus's checker on BNB Testnet trusts an older key and refuses today's proofs, so we check the same signature against the current key. [Evidence](TESTNET_RUN.md).
- **The reader's wallet sends the request.** Primus's SDK normally sends it through a Primus server, whose wallet had run out of test BNB. The contract is open to anyone, so the site calls it directly.
- **Nothing is stored in the browser.** Primus's SDK keeps the opening key in browser storage. This site uses only its decryption engine and keeps the key in memory.
- **Spare nodes.** Reads move to another public node if one fails. The spare nodes cannot search events, so the site reads whole blocks from them instead.
