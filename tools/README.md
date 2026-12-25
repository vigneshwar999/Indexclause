# Tools

Both folders need Node 20 or newer. Run `npm ci --ignore-scripts` in each one first. Test networks only.

## `proof`: get and record an official number

You need a free Primus App ID: at [dev.primuslabs.xyz](https://dev.primuslabs.xyz) choose **New Backend Project**. Copy `.env.example` to `.env` and fill in `APP_ID` and `APP_SECRET`. Never commit that file.

| Command | What it does |
|---|---|
| `node prove-month.cjs 2026 M11` | Shows what would be asked. Sends nothing |
| `node prove-month.cjs 2026 M11 --send` | Gets a real proof from Primus and saves it. No gas |
| `node ../../contracts/script/check-proof.mjs proof-2026-M11.json` | Runs a proof through our contract rules on a private chain. Run `npm ci --ignore-scripts` and `npm run build` in `contracts` first |
| `node record-month.cjs` | Shows which recent months are missing on the chain |
| `node record-month.cjs --send` | Proves and records them. Also needs `RECORDER_KEY`, a wallet with a little test BNB and nothing else |

The copied App Secret can be one digit short, because a leading zero is dropped. The script puts it back and checks that it belongs to the App ID.

## `fhe`: run a whole agreement

`node new-wallet.mjs` makes two test wallets and saves their keys in `.env`. Send the first one about 0.02 test BNB.

| Command | What it does |
|---|---|
| `node rehearse.mjs` | Everything except decryption, on a private copy of BNB Testnet. Free. Needs `contracts` built, as above |
| `node testnet.mjs` | Checks everything and shows the cost. Sends nothing |
| `node testnet.mjs --send` | Deploys new contracts and runs the whole story with real proofs. About 0.004 test BNB |
| `node example.mjs` | Makes one more agreement on the live contracts. Add `--send` to do it. Works only with our own test wallets |
| `node check-run.mjs <progress file>` | Checks a finished run on a second public node. Uses no keys |

`simulated-proof-*` files come from a run made before we had an App ID. Its proofs were signed by our own test wallet, not by Primus.
