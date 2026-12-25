// Spike A: prove one BLS CPI month with Primus zkTLS and check it on chain.
//
//   node prove-month.cjs 2026 M11              dry run: no key, no transaction
//   node prove-month.cjs 2026 M11 --send       real run: needs PRIVATE_KEY in .env and test gas
//   options: --chain 97 | 84532   --mode proxytls | mpctls
//
// It refuses to pay for a task while the attestor does not answer. It never fakes a result.
require('dotenv').config({ quiet: true });
const { ethers } = require('ethers'); // v5, as network-core-sdk needs

const URL_PINNED = 'https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0';
const SERIES = 'CUUR0000SA0'; // CPI-U, US city average, all items, NOT seasonally adjusted
const ELEMENT = /^\$\.Results\.series\[0\]\.data\[(\d+)\]\.(year|period|value)$/;
const CHAINS = {
  97: { rpc: 'https://data-seed-prebsc-1-s1.bnbchain.org:8545', task: '0x05e55E36C33324C81e163125d36Ac26f585ACa8e', node: '0xE8AeA2A1d891bA268c16b657B9A53EF187425c21' },
  84532: { rpc: 'https://sepolia.base.org', task: '0xC02234058caEaA9416506eABf6Ef3122fCA939E8', node: '0xF7dc28456B19b2f8ca80B363c911CaDE1FB84bC6' },
};

const resolvesFor = (i) => [[
  { keyName: 'seriesID', parseType: 'json', parsePath: '$.Results.series[0].seriesID' },
  { keyName: 'year', parseType: 'json', parsePath: `$.Results.series[0].data[${i}].year` },
  { keyName: 'period', parseType: 'json', parsePath: `$.Results.series[0].data[${i}].period` },
  { keyName: 'value', parseType: 'json', parsePath: `$.Results.series[0].data[${i}].value` },
]];

// The same rules the registry contract will need. Throws on anything unexpected.
function checkProof(att) {
  const fail = (why) => { throw new Error('rejected: ' + why); };
  if (att.request.length !== 1) fail('expected exactly one request');
  const r = att.request[0];
  if (r.url !== URL_PINNED) fail('wrong URL');
  if (r.method !== 'GET') fail('wrong method');
  if (r.body) fail('unexpected body');
  const fields = att.responseResolve[0].oneUrlResponseResolve;
  if (att.responseResolve.length !== 1 || fields.length !== 4) fail('wrong number of fields');
  const path = Object.fromEntries(fields.map((f) => [f.keyName, f.parsePath]));
  if (path.seriesID !== '$.Results.series[0].seriesID') fail('wrong series path');
  const idx = ['year', 'period', 'value'].map((k) => { const m = ELEMENT.exec(path[k] ?? ''); if (!m || m[2] !== k) fail(`wrong ${k} path`); return m[1]; });
  if (new Set(idx).size !== 1) fail('year, period and value come from different elements');
  const d = JSON.parse(att.data);
  if (d.seriesID !== SERIES) fail('wrong series');
  if (!/^\d{4}$/.test(d.year)) fail('bad year');
  if (!/^M(0[1-9]|1[0-2])$/.test(d.period)) fail('not a month (M13 is an annual average)');
  if (d.value === '-') return { year: +d.year, month: +d.period.slice(1), status: 'not published' };
  if (!/^\d{1,4}\.\d{3}$/.test(d.value)) fail('bad value');
  return { year: +d.year, month: +d.period.slice(1), status: 'published', thousandths: +d.value.replace('.', '') };
}

const attestorAnswers = (host) => new Promise((done) => {
  let ws; const end = (v) => { clearTimeout(t); try { ws?.close(); } catch {} done(v); };
  const t = setTimeout(() => end(false), 8000);
  try { ws = new WebSocket(`wss://${host}/algoproxy`); ws.onopen = () => end(true); ws.onerror = () => end(false); } catch { end(false); }
});

async function currentAttestor(provider, c) {
  const abi = ['function selectNodes(bytes32,uint256) view returns(address[])', 'function getNodeInfo(address) view returns((uint64 version,uint8 status,address owner,address attestor,address recipient,string metaUrl,string[] urls,uint256 a,uint256 b,uint256 d,uint256 e,uint256 f))'];
  const i = new ethers.utils.Interface(abi);
  const raw = await provider.call({ from: c.task, to: c.node, data: i.encodeFunctionData('selectNodes', [ethers.utils.id('spike'), 1]) });
  const [address] = i.decodeFunctionResult('selectNodes', raw)[0];
  const info = await new ethers.Contract(c.node, abi, provider).getNodeInfo(address);
  return { address, host: info.urls[0] };
}

async function main() {
  const [year, period] = process.argv.slice(2);
  const opt = (n, d) => { const k = process.argv.indexOf('--' + n); return k > 0 ? process.argv[k + 1] : d; };
  const send = process.argv.includes('--send'), chainId = +opt('chain', '97'), mode = opt('mode', 'proxytls'), c = CHAINS[chainId];
  if (!/^\d{4}$/.test(year ?? '') || !/^M(0[1-9]|1[0-2])$/.test(period ?? '')) throw new Error('usage: node prove-month.cjs 2026 M11 [--send] [--chain 97] [--mode proxytls]');
  if (!c) throw new Error('unknown chain ' + chainId);

  const body = await (await fetch(URL_PINNED)).json();
  if (body.status !== 'REQUEST_SUCCEEDED') throw new Error('BLS: ' + JSON.stringify(body.message));
  const data = body.Results.series[0].data, index = data.findIndex((x) => x.year === year && x.period === period);
  if (index < 0) throw new Error(`BLS has no row for ${year} ${period}`);
  console.log('BLS row', index, JSON.stringify(data[index]));
  const requests = [{ url: URL_PINNED, method: 'GET', header: {}, body: '' }], responseResolves = resolvesFor(index);

  const provider = new ethers.providers.StaticJsonRpcProvider(c.rpc, chainId);
  const a = await currentAttestor(provider, c), up = await attestorAnswers(a.host);
  console.log(`attestor ${a.address} on chain ${chainId}: ${up ? 'answers' : 'DOES NOT ANSWER'}`);

  if (!send) {
    const pretend = { request: requests, responseResolve: [{ oneUrlResponseResolve: responseResolves[0] }], data: JSON.stringify({ seriesID: body.Results.series[0].seriesID, year, period, value: data[index].value }) };
    console.log('DRY RUN, not a proof. The rules would read:', JSON.stringify(checkProof(pretend)));
    return;
  }
  if (!up) throw new Error('stopped before paying: the attestor does not answer');
  if (!process.env.PRIVATE_KEY) throw new Error('PRIVATE_KEY is not set in .env');
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider), before = await wallet.getBalance(), t0 = Date.now();
  const { PrimusNetwork } = require('@primuslabs/network-core-sdk');
  const primus = new PrimusNetwork();
  await primus.init(wallet, chainId);
  const task = await primus.submitTask({ address: wallet.address });
  console.log('task', task.taskId, 'tx', task.taskTxHash);
  const [res] = await primus.attest({ address: wallet.address, ...task, requests, responseResolves, attMode: { algorithmType: mode } });
  console.log('attested in', ((Date.now() - t0) / 1000).toFixed(1), 's; report tx', res.reportTxHash);
  const [onchain] = await primus.verifyAndPollTaskResult({ taskId: res.taskId, reportTxHash: res.reportTxHash });
  console.log('raw on-chain attestation', JSON.stringify(onchain, null, 1));
  console.log('RESULT', JSON.stringify(checkProof(onchain.attestation)), 'cost', ethers.utils.formatEther(before.sub(await wallet.getBalance())));
}

module.exports = { checkProof, resolvesFor, URL_PINNED };
if (require.main === module) main().then(() => process.exit(0), (e) => { console.error('FAILED:', e.message ?? e); process.exit(1); });
