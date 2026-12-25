// Makes a clean example agreement on BNB Testnet for visitors, on the contracts from the real run. Test money only.
//   node example.mjs           shows what it would do. Sends nothing
//   node example.mjs --send    offer, read, sign, raise, pay once. Progress is kept in example-state.json, so it can be stopped and resumed
// Two changes are agreed: one due two minutes after the offer, and one due in a year. Amounts are made up.
import dotenv from 'dotenv';
import { ethers } from 'ethers';
import { readFileSync } from 'node:fs';
import { connect, encryptDirect, decryptDirect } from './direct.mjs';
import { art, open, AMOUNT } from './story.mjs';

dotenv.config({ path: process.env.ENV_FILE ?? new URL('.env', import.meta.url), quiet: true });
const provider = new ethers.JsonRpcProvider('https://bsc-testnet-rpc.publicnode.com', 97, { staticNetwork: true }), run = JSON.parse(readFileSync(new URL('real-run-state.json', import.meta.url), 'utf8'));
const [landlord, tenant] = [process.env.LANDLORD_KEY, process.env.TENANT_KEY].map((k) => new ethers.Wallet(k, provider));
const state = open(new URL('example-state.json', import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1')), { s, save } = state, t0 = Date.now(), say = (...x) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...x);
const at = (k, n, who) => new ethers.Contract(run.steps[`deploy ${k}`].address, art(n, n).abi, who), clause = at('clause', 'IndexClause', landlord), clauseB = at('clause', 'IndexClause', tenant), token = at('token', 'TestDollar', tenant);
const step = async (name, send) => { // remembers the hash before waiting, so nothing is sent twice
  if (s.steps[name]?.ok) return s.steps[name]; let tx = s.steps[name]?.tx; if (!tx) { tx = (await send()).hash; s.steps[name] = { tx }; save(); }
  const r = await provider.waitForTransaction(tx, 1, 120_000); if (!r) throw new Error(`${name}: not confirmed yet, run again`); if (r.status !== 1) { delete s.steps[name]; save(); throw new Error(`${name}: refused, ${tx}`); }
  s.steps[name] = { ok: true, tx, block: r.blockNumber }; save(); say('ok  ', name, tx); return s.steps[name]; };
const pending = (n) => { const p = ((s.asked ??= {})[n] ??= {}); if (!p.save) Object.defineProperty(p, 'save', { value: save }); return p; };
const check = async (name, who, handle, want) => { if (s.steps[name]?.ok) return; const got = await decryptDirect(connect(who), { handle, contractAddress: clause.target, timeoutMs: 120_000, pending: pending(name) }); if (BigInt(got) !== want) throw new Error(name + ': wrong amount'); s.steps[name] = { ok: true, tx: pending(name).tx }; save(); say('ok  ', name, '(matches the plain sum)'); };
let code = 1;
try {
  if (!process.argv.includes('--send')) { say('nothing sent. Would make agreement No.', String((await clause.count()) + 1n), 'on', clause.target, '| landlord has', ethers.formatEther(await provider.getBalance(landlord.address)), 'tenant has', ethers.formatEther(await provider.getBalance(tenant.address)), 'test BNB'); code = 0; }
  else {
    if ((await provider.getBalance(tenant.address)) < ethers.parseEther('0.002')) await step('tenant gets gas money', () => landlord.sendTransaction({ to: tenant.address, value: ethers.parseEther('0.004') }));
    await step('landlord offers', async () => {
      const sealed = await encryptDirect(connect(landlord), { value: AMOUNT, contractAddress: clause.target, timeoutMs: 120_000, pending: pending('landlord offers') });
      s.dueAt = (await provider.getBlock('latest')).timestamp + 120; s.nextAt = Date.UTC(2027, 11, 25) / 1000; save();
      const terms = { payer: tenant.address, payee: landlord.address, token: token.target, currency: '0x555344', decimals: 2, baseMonth: 202511, endsAt: 0, missingMonthRule: 0, steps: [{ dueAt: s.dueAt, indexMonth: 202611, floorPpm: 1_000_000, capPpm: 1_050_000 }, { dueAt: s.nextAt, indexMonth: 202711, floorPpm: 1_000_000, capPpm: 1_102_500 }] };
      return clause.propose(terms, sealed, { value: await clause.quotePropose() }); });
    if (!s.id) { const r = await provider.getTransactionReceipt(s.steps['landlord offers'].tx); s.id = String(r.logs.filter((l) => l.address === clause.target).map((l) => clause.interface.parseLog(l)).find((l) => l?.name === 'Proposed').args.id); save(); say('     this is agreement No.', s.id); }
    await check('tenant reads the amount before signing', tenant, await clause.amountAt(s.id, 0), AMOUNT);
    await step('tenant signs', async () => clauseB.sign(s.id, await clause.termsHash(s.id)));
    for (;;) { const left = s.dueAt - (await provider.getBlock('latest')).timestamp; if (left <= 0) break; say('     the raise is due in', left, 's'); await new Promise((r) => setTimeout(r, Math.min(left, 30) * 1000 + 500)); }
    await step('raise', async () => clause.adjust(s.id, 1, { value: await clause.quoteAdjust() }));
    const a = await clause.adjustment(s.id, 1), plain = (AMOUNT * a.multiplier * 2n + a.divisor) / (2n * a.divisor); await check('tenant reads the new amount', tenant, a.amount, plain);
    await step('tenant gets test dollars', async () => token.mint(500_000n, { value: await token.quoteMint() }));
    await step('tenant lets the agreement move them', async () => token.setOperator(clause.target, (await provider.getBlock('latest')).timestamp + 3600));
    await step('tenant pays', async () => clauseB.pay(s.id, 202701, { value: await clause.quotePay(await token.quoteTransfer()) }));
    await check('landlord reads: was it enough?', landlord, (await clause.payments(s.id))[0].covered, 1n); say('done. Agreement No.', s.id); code = 0;
  }
} catch (e) { say('STOPPED:', e.shortMessage ?? e.message); }
provider.destroy(); setTimeout(() => process.exit(code), 300);
