// Get a REAL proof of one BLS month from Primus, using its App ID service. Costs no gas.
//
//   node prove-month.cjs 2026 M11            dry run: shows what would be asked, contacts only BLS
//   node prove-month.cjs 2026 M11 --send     real proof: needs APP_ID and APP_SECRET in .env
//   option: --mode proxytls | mpctls
//
// It saves the proof as proof-<year>-<month>.json. Check it with: node ../../contracts/script/check-proof.mjs <file>
// It never makes up a result.
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: process.env.ENV_FILE ?? path.join(__dirname, '.env'), quiet: true });
const URL_PINNED = 'https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0';

async function main() {
  const [year, period] = process.argv.slice(2);
  const send = process.argv.includes('--send'), k = process.argv.indexOf('--mode'), mode = k > 0 ? process.argv[k + 1] : 'proxytls';
  if (!/^\d{4}$/.test(year ?? '') || !/^M(0[1-9]|1[0-2])$/.test(period ?? '') || !['proxytls', 'mpctls'].includes(mode)) throw new Error('usage: node prove-month.cjs 2026 M11 [--send] [--mode proxytls|mpctls]');

  const body = await (await fetch(URL_PINNED)).json();
  if (body.status !== 'REQUEST_SUCCEEDED') throw new Error('BLS: ' + JSON.stringify(body.message)); // for example, the daily limit
  const rows = body.Results.series[0].data, row = rows.findIndex((r) => r.year === year && r.period === period);
  if (row < 0) throw new Error(`BLS lists no ${period} ${year}`);
  const request = { url: URL_PINNED, method: 'GET', header: {}, body: '' };
  const fields = [{ keyName: 'seriesID', parsePath: '$.Results.series[0].seriesID' }, ...['year', 'period', 'value'].map((f) => ({ keyName: f, parsePath: `$.Results.series[0].data[${row}].${f}` }))];
  console.log('BLS row', row, JSON.stringify(rows[row]));
  if (!send) { console.log('DRY RUN, not a proof. Would ask Primus to prove', JSON.stringify(fields, null, 1), 'from', URL_PINNED); return; }

  const APP_ID = process.env.APP_ID?.trim(), given = process.env.APP_SECRET?.trim().replace(/^0x/, '');
  if (!APP_ID || !given) throw new Error('APP_ID and APP_SECRET are not set in .env');
  // The secret copied from Primus's website can lack its leading zeros, so put them back. The App ID is the secret's own
  // address, which proves the result is right. Errors here never repeat the secret.
  if (!/^[0-9a-fA-F]{1,64}$/.test(given)) throw new Error('APP_SECRET is not in the expected form');
  const APP_SECRET = '0x' + given.padStart(64, '0');
  if (new (require('ethers').ethers.Wallet)(APP_SECRET).address.toLowerCase() !== APP_ID.toLowerCase()) throw new Error('APP_SECRET does not belong to this APP_ID');
  const { PrimusCoreTLS } = require('@primuslabs/zktls-core-sdk');
  const primus = new PrimusCoreTLS();
  const t0 = Date.now(), secs = () => ((Date.now() - t0) / 1000).toFixed(1) + ' s';
  console.log('started Primus', JSON.stringify(await primus.init(APP_ID, APP_SECRET)), secs());
  const ask = primus.generateRequestParams(request, fields);
  ask.setAttMode({ algorithmType: mode, resultType: 'plain' });
  const proof = await primus.startAttestation(ask);
  console.log('proof received', secs());
  if (primus.verifyAttestation(proof) !== true) throw new Error("the proof is not signed by Primus's current key");
  const file = path.join(process.env.PROOF_DIR ?? __dirname, `proof-${year}-${period}.json`);
  fs.writeFileSync(file, JSON.stringify({ row, mode, proof }, null, 2));
  console.log(JSON.stringify(proof, null, 1));
  console.log('saved', path.basename(file));
}
main().then(() => process.exit(0), (e) => { console.error('FAILED:', e.code ?? '', e.message || JSON.stringify(e)); process.exit(1); });
