// LOCAL SIMULATION: the whole story from offer to payment, with real BLS numbers.
import { readFileSync } from 'node:fs';
import { ethers } from 'ethers';
import { startChain, deployLocal, simulateProof, testWallet, LABEL } from './local.mjs';

const bls = JSON.parse(readFileSync(new URL('../test/fixtures/bls-v1-2026-12-24.json', import.meta.url), 'utf8'));
const START = 1798156800, JAN_2027 = 1798761600; // 25 December 2026, 1 January 2027
const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(n) / 100);
const say = (...x) => console.log(`[${LABEL}]`, ...x);
const { provider, stop } = await startChain({ port: Number(process.env.PORT ?? 8547), timestamp: START });
let failed = false;
const check = (what, ok) => { say(ok ? 'ok  ' : 'FAIL', what); failed ||= !ok; };
try {
  const c = await deployLocal(provider);
  const [landlord, tenant, stranger, auditor] = [0, 1, 2, 3].map((i) => testWallet(i, provider));
  const who = Object.fromEntries(await Promise.all(Object.entries({ landlord, tenant, stranger, auditor }).map(async ([k, w]) => [k, await w.getAddress()])));
  const done = async (label, tx) => { const r = await (await tx).wait(); say(`${label}: gas ${r.gasUsed}`); return r; };
  const read = (h, reader) => c.fhe.simulateDecrypt(h, reader);
  const prove = async (y, p) => { const { attestation, row } = await simulateProof(c, bls, y, p, Date.UTC(2026, 11, 25)); return done(`index for ${p} ${y} recorded`, c.registry.connect(stranger).submit(attestation, row)); };

  await prove(2025, 'M11');
  const terms = { payer: who.tenant, payee: who.landlord, token: c.token.target, currency: '0x555344', decimals: 2, baseMonth: 202511, endsAt: 0, missingMonthRule: 0, steps: [{ dueAt: JAN_2027, indexMonth: 202611, floorPpm: 1_000_000, capPpm: 1_050_000 }] };
  const [handle, data] = await c.fhe.simulateEncrypt(200000n, who.landlord, c.clause.target, ethers.id('salt'));
  await done('landlord offers 2,000.00', c.clause.connect(landlord).propose(terms, { handle, data }, { value: await c.clause.quotePropose() }));
  check('tenant reads the amount before signing: ' + money(await read(await c.clause.amountAt(1, 0), who.tenant)), (await read(await c.clause.amountAt(1, 0), who.tenant)) === 200000n);
  await done('tenant signs', c.clause.connect(tenant).sign(1, await c.clause.termsHash(1)));

  await prove(2026, 'M11');
  const early = await c.clause.connect(stranger).adjust.staticCall(1, 1, { value: ethers.parseEther('0.01') }).then(() => 'allowed', (e) => e.revert?.name);
  check('raising early is refused: ' + early, early === 'NotDueYet');
  await provider.send('anvil_setNextBlockTimestamp', [JAN_2027]);
  await done('a stranger triggers the raise', c.clause.connect(stranger).adjust(1, 1, { value: ethers.parseEther('0.01') }));
  const a = await c.clause.adjustment(1, 1);
  const amount = await read(a.amount, who.tenant);
  const plain = (200000n * a.multiplier * 2n + a.divisor) / (2n * a.divisor);
  say(`public: ${a.multiplier} / ${a.divisor}`, `private to the two parties: ${money(amount)}`);
  check(`same sum in plain maths: ${money(plain)}`, amount === plain && amount === 207354n);
  const nosy = await read(a.amount, who.stranger).then(() => 'allowed', (e) => e.revert?.name ?? e.shortMessage);
  check('a stranger cannot read it: ' + nosy, nosy === 'NotAllowed');

  await done('tenant gets test money', c.token.connect(tenant).mint(500000, { value: await c.token.quoteMint() }));
  await done('tenant lets the agreement move it', c.token.connect(tenant).setOperator(c.clause.target, 2n ** 48n - 1n));
  await done('tenant pays', c.clause.connect(tenant).pay(1, 202701, { value: await c.clause.quotePay(await c.token.quoteTransfer()) }));
  const [p] = await c.clause.payments(1);
  check('the encrypted check says the payment covered the rent', (await read(p.covered, who.landlord)) === 1n);
  check('landlord received ' + money(await read(p.amount, who.landlord)), (await read(p.amount, who.landlord)) === 207354n);

  await done('tenant shares one amount with an auditor', c.clause.connect(tenant).addReader(1, 1, who.auditor));
  check('auditor reads that one', (await read(a.amount, who.auditor)) === 207354n);
  const other = await read(await c.clause.amountAt(1, 0), who.auditor).then(() => 'allowed', (e) => e.revert?.name ?? e.shortMessage);
  check('but not the starting amount: ' + other, other === 'NotAllowed');

  await prove(2025, 'M10');
  const [status] = await c.registry.entry(await c.registry.SERIES_ID(), 202510);
  check('October 2025 is stored as not published', status === 2n);
} catch (e) { failed = true; console.error(e); } finally { stop(); }
process.exitCode = failed ? 1 : 0;
