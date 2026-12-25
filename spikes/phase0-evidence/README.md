# Research evidence

Collected on 24 December 2026, about 15:15 to 15:45 UTC. Every script only reads: no key, no transaction. They need Node 20+ and `ethers` 6.

| File | Shows |
|---|---|
| `scripts/verify.mjs` | Which public nodes can serve past data. **Run first**: several cannot |
| `scripts/final.mjs` | The outage timeline: measured block times, submitted against reported, wallet activity |
| `scripts/stop.mjs` | The last transaction by the zkTLS reporting wallet |
| `scripts/att.mjs` | Attestors, fees and task counts on four chains |
| `scripts/p.mjs` | FHE and zkTLS contracts, versions, wiring and balances on BNB Testnet |
| `scripts/relayer.mjs` | Failed attempt to find the FHE relayer wallet. Inconclusive |
| `opprices.json` | Live FHE price per operation, in wei: `[operation, price]` |
| `bls/v1-keyless-2026-12-24.json` | BLS v1 response, one fixed URL |
| `bls/v2-keyless-2025-2026.json` | BLS v2 response without a key |

## Key output, copied from the runs

```text
BASE block time measured 0.200 s; 43200 blocks = 2.4 h; head 2026-12-24T15:31Z
last report block 75110739 2026-12-22T12:53Z
60000 blocks up to the last report: submitted 7, reported 7 (failed chunks 0/32)
60000 blocks after it: submitted 31, reported 0 (failed chunks 0/32)

BNB block time measured 0.451 s; head 2026-12-24T15:31Z
coproc A       0d:63654  1d:63654  4d:63654  8d:63653  15d:63362  30d:55556
coproc B       0d:13401  1d:13401  4d:13401  8d:13401  15d:13401  30d:13401
coproc C       0d:13065  1d:13065  4d:13065  8d:13065  15d:13065  30d:13065
key 1          0d:21590  1d:21590  4d:21590  8d:21590  15d:21234  30d:17877
key 2          0d:19328  1d:19328  4d:19328  8d:19328  15d:19116  30d:16463
key 3          0d:19473  1d:19473  4d:19473  8d:19473  15d:19261  30d:16608
zkTLS taskCount 0d:299  1d:299  4d:299  8d:299  15d:299  30d:299
```

Control: a transaction by the reporting wallet on 17 December raises its count from 134118 to 134119 on three Base Sepolia nodes. One BNB Testnet node passed the same kind of check with one known transaction.
