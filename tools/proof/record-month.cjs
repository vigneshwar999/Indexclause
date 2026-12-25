// Proves new BLS months with Primus and records them on BNB Testnet. Made for the monthly GitHub job, and works by hand too.
//   node record-month.cjs                  shows which recent months are missing on the chain. Sends nothing
//   node record-month.cjs --send           proves and records them
//   node record-month.cjs 2026 M10 --send  one chosen month
// Needs APP_ID, APP_SECRET and RECORDER_KEY (a wallet with a little test BNB and nothing else). Ends with an error if anything fails.
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
require('dotenv').config({ path: process.env.ENV_FILE ?? path.join(__dirname, '.env'), quiet: true });
const { ethers } = require('ethers');
const REGISTRY = '0xC5f27D10f755610903A5695d913723A5e7f744c0', URL_BLS = 'https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0', OUT = path.join(__dirname, '../../web/public/proofs');
const ATT = 'tuple(address recipient,tuple(string url,string header,string method,string body) request,tuple(string keyName,string parseType,string parsePath)[] reponseResolve,string data,string attConditions,uint64 timestamp,string additionParams,tuple(address attestorAddr,string url)[] attestors,bytes[] signatures)';
const abi = ['function SERIES_ID() view returns (bytes32)', 'function entry(bytes32,uint24) view returns (uint8 status,tuple(uint32 value,uint32 otherValue,uint40 valueFirstSeen,uint40 missingLastSeen,address attestor,bytes32 proof) e)', `function submit(${ATT} a,uint256 row) returns (uint24)`];
async function main() {
  const send = process.argv.includes('--send'), [year, period] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  const p = new ethers.providers.StaticJsonRpcProvider('https://bsc-testnet-rpc.publicnode.com', 97), registry = new ethers.Contract(REGISTRY, abi, p), series = await registry.SERIES_ID();
  const bls = await (await fetch(URL_BLS)).json(); if (bls.status !== 'REQUEST_SUCCEEDED') throw new Error('BLS: ' + JSON.stringify(bls.message));
  const months = bls.Results.series[0].data.filter((r) => /^M(0[1-9]|1[0-2])$/.test(r.period)), wanted = year ? months.filter((r) => r.year === year && r.period === period) : months.slice(0, 3);
  if (!wanted.length) throw new Error('BLS does not list that month');
  let recorded = 0;
  for (const r of wanted) {
    const m = Number(r.year + r.period.slice(1)), { status } = await registry.entry(series, m), name = `${r.year} ${r.period}`;
    if (status !== 0) { console.log(name, 'is already recorded'); continue; }
    if (!send) { console.log(name, 'is missing on the chain. BLS says', r.value); continue; }
    execFileSync(process.execPath, [path.join(__dirname, 'prove-month.cjs'), r.year, r.period, '--send'], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, PROOF_DIR: __dirname } });
    const file = path.join(__dirname, `proof-${r.year}-${r.period}.json`), { proof, row } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const key = process.env.RECORDER_KEY; if (!key) throw new Error('RECORDER_KEY is not set');
    const wallet = new ethers.Wallet(key, p), c = registry.connect(wallet);
    await c.callStatic.submit(proof, row); // a free rehearsal: a bad proof costs nothing
    const tx = await c.submit(proof, row), receipt = await tx.wait(); if (receipt.status !== 1) throw new Error('the chain refused ' + tx.hash);
    const now = await registry.entry(series, m, { blockTag: receipt.blockNumber }); if (now.status === 0) throw new Error(name + ' is still not recorded');
    fs.copyFileSync(file, path.join(OUT, `${m}.json`)); recorded++;
    console.log(name, now.status === 2 ? 'recorded as not published' : 'recorded as ' + now.e.value / 1000, tx.hash);
  }
  console.log(send ? `${recorded} recorded` : 'nothing sent');
}
main().then(() => process.exit(0), (e) => { console.error('FAILED:', e.errorName ?? e.reason ?? e.message); process.exit(1); });
