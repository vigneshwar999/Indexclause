// Checks a finished run using public chain data only: no keys, no secrets. Writes the table of links to a file.
//   node check-run.mjs <progress file> <table to write>
// It confirms every transaction on a different public node from the one the run used. That node refuses log searches, so the
// first node is used to find Primus's answers, and each one found is then confirmed on the second.
import { ethers } from 'ethers';
import { readFileSync, writeFileSync } from 'node:fs';
const [, , file, out] = process.argv, s = JSON.parse(readFileSync(file, 'utf8'));
const provider = new ethers.JsonRpcProvider(process.env.CHECK_RPC_URL ?? 'https://data-seed-prebsc-1-s1.bnbchain.org:8545', 97, { staticNetwork: true, batchMaxCount: 1 });
const finder = new ethers.JsonRpcProvider('https://bsc-testnet-rpc.publicnode.com', 97, { staticNetwork: true });
const CV = '0x26123D7a7406c3a1D54C15C8A129f2bdB55C4dec', DEC = '0x979A0Ccee4546dCDd0234db28cFf1A06DE2eb4d7', ours = new Set([s.landlord, s.tenant].map((x) => x.toLowerCase()));
const link = (tx) => `[${tx.slice(0, 10)}…](https://testnet.bscscan.com/tx/${tx})`, bnb = (w) => (+ethers.formatEther(w)).toFixed(6);
const again = async (f) => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i > 5) throw e; await new Promise((r) => setTimeout(r, 400 * 2 ** i)); } };
const rows = [], problems = []; let gas = 0n, fees = 0n, prepaid = 0n;
const look = async (name, tx, who) => {
  const [r, t] = await Promise.all([again(() => provider.getTransactionReceipt(tx)), again(() => provider.getTransaction(tx))]);
  if (!r || r.status !== 1) { problems.push(`${name}: not confirmed ${tx}`); return; }
  if (who === 'primus' && ours.has(r.from.toLowerCase())) problems.push(`${name}: this answer came from our own wallet`);
  if (who !== 'primus') { gas += r.gasUsed; fees += r.gasUsed * r.gasPrice; if (t.to && t.value && !name.includes('gas money')) prepaid += t.value; }
  rows.push({ block: r.blockNumber, i: r.index, name, tx, gas: r.gasUsed, fee: r.gasUsed * r.gasPrice, value: t.value, who: who === 'primus' ? `Primus ${r.from.slice(0, 8)}…` : r.from.toLowerCase() === s.landlord.toLowerCase() ? 'landlord' : r.from.toLowerCase() === s.tenant.toLowerCase() ? 'tenant' : 'accountant' });
  return r;
};
const jobs = [];
for (const [name, x] of Object.entries(s.steps)) if (x.tx) jobs.push(() => look((s.proofs ?? '').startsWith('SIMULATED') ? name.replace('BLS proof', 'SIMULATED proof') : name, x.tx));
for (const [name, x] of Object.entries(s.asked ?? {})) jobs.push(async () => {
  const sealed = name === 'landlord offers', r = await look(`asks Primus: ${sealed ? 'vouch for the encrypted amount' : name}`, x.tx);
  // Find Primus's answer to exactly this request.
  const logs = await again(async () => finder.getLogs({ address: sealed ? CV : DEC, fromBlock: r.blockNumber, toBlock: Math.min(r.blockNumber + 200, await finder.getBlockNumber()) }));
  const id = r.logs.find((l) => [CV, DEC].some((a) => a.toLowerCase() === l.address.toLowerCase())).topics[1], seen = new Set();
  for (const l of logs) if (l.topics[1] === id && l.transactionHash !== x.tx && !seen.has(l.transactionHash)) { seen.add(l.transactionHash); await look(`Primus answers: ${sealed ? 'the encrypted amount' : name}`, l.transactionHash, 'primus'); }
  const need = sealed ? 1 : 2; if (seen.size < need) problems.push(`${name}: found ${seen.size} answers, needed ${need}`);
});
for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map((j) => j()));
rows.sort((a, b) => a.block - b.block || a.i - b.i);
const blocks = new Map(); for (const n of new Set(rows.map((r) => r.block))) blocks.set(n, (await again(() => provider.getBlock(n))).timestamp);
const t0 = blocks.get(rows[0].block);
// The agreement's public numbers, read straight from the contract.
const clause = new ethers.Contract(s.steps['deploy clause'].address, ['function adjustment(uint256,uint256) view returns ((bytes32 amount,uint32 indexNow,uint32 indexBase,uint8 source,uint8 baseSource,uint32 multiplier,uint32 divisor,uint40 madeAt))', 'function REGISTRY() view returns (address)'], provider);
const registry = await clause.REGISTRY(), verifier = await new ethers.Contract(registry, ['function VERIFIER() view returns (address)'], provider).VERIFIER().catch(() => s.steps['deploy verifier'].address);
const attestor = await new ethers.Contract(verifier, ['function ATTESTOR() view returns (address)'], provider).ATTESTOR(), a = s.id ? await clause.adjustment(s.id, 1) : null;
const text = [
  `Proofs: **${s.proofs ?? 'none in this run'}**. The proof checker trusts \`${attestor}\`.`, '',
  ...(a?.madeAt ? [`Public sum on the chain: starting amount x ${a.multiplier} / ${a.divisor}. The amounts are encrypted: \`${a.amount}\` is all the public can see.`, ''] : []),
  '| Contract | Address |', '|---|---|', ...['verifier', 'registry', 'clause', 'token'].map((k) => `| ${k} | [\`${s.steps['deploy ' + k].address}\`](https://testnet.bscscan.com/address/${s.steps['deploy ' + k].address}) |`), '',
  '| Time | Step | Sent by | Transaction | Gas | Gas cost | Sent with it |', '|---|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${blocks.get(r.block) - t0} s | ${r.name} | ${r.who} | ${link(r.tx)} | ${r.gas.toLocaleString('en-US')} | ${r.who.startsWith('Primus') ? 'paid by Primus' : bnb(r.fee)} | ${r.value ? bnb(r.value) : ''} |`), '',
  `Our gas: ${gas.toLocaleString('en-US')}, or ${bnb(fees)} test BNB. Primus's FHE fees: ${bnb(prepaid)} test BNB. Together ${bnb(fees + prepaid)}.`, '',
].join('\n');
if (out) writeFileSync(out, text);
console.log(text); console.log(problems.length ? 'PROBLEMS\n' + problems.join('\n') : `ok: ${rows.length} transactions confirmed on a second node, ${rows.filter((r) => r.who.startsWith('Primus')).length} of them sent by Primus's machines, none by us in their name`);
provider.destroy(); finder.destroy(); process.exitCode = problems.length ? 1 : 0;
