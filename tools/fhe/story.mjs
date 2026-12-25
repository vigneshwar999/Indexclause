// The whole IndexClause story on BNB Testnet (or a private copy of it), one step at a time.
// Finished steps are written to a state file, so a stopped run carries on instead of paying twice.
import { ethers } from 'ethers';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, encryptDirect, decryptDirect, refusalFor } from './direct.mjs';

const contracts = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../contracts');
export const art = (f, n) => JSON.parse(readFileSync(path.join(contracts, 'out', `${f}.sol`, `${n}.json`), 'utf8'));
const NAMES = { verifier: 'PrimusProofVerifier', registry: 'IndexRegistry', clause: 'IndexClause', token: 'TestDollar' };
export const AMOUNT = 200000n; // 2,000.00. Made up
const cents = (n) => `${n / 100n}.${String(n % 100n).padStart(2, '0')}`;

export function open(file) {
  const s = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { steps: {} };
  return { s, save: () => file && writeFileSync(file, JSON.stringify(s, null, 2) + '\n') };
}

/** `decrypt` may be replaced in a rehearsal, where nobody can answer for Primus's key holders. */
export async function play({ provider, landlord, tenant, attestor, proofs, state, say, waitUntil, delay = 420, timeoutMs = 180_000, decrypt = decryptDirect, only }) {
  const { s, save } = state, A = await landlord.getAddress(), B = await tenant.getAddress();
  s.landlord ??= A; s.tenant ??= B; s.startedAt ??= new Date().toISOString();
  if (s.landlord !== A || s.tenant !== B) throw new Error('the state file belongs to other wallets');

  // One step: skip it if it is done; send once; remember the hash BEFORE waiting, so a lost answer is looked up, not sent again.
  const step = async (name, send) => {
    const old = s.steps[name];
    if (old?.ok) return old;
    let hash = old?.tx;
    const t0 = Date.now();
    if (!hash) { const tx = await send(); hash = tx.hash; s.steps[name] = { tx: hash }; save(); }
    const r = await provider.waitForTransaction(hash, 1, 120_000);
    if (!r) throw new Error(`${name}: no answer from the chain yet for ${hash}. Run again to check it. Nothing will be sent twice`);
    if (r.status !== 1) { delete s.steps[name]; s.failed = [...(s.failed ?? []), { name, tx: hash }]; save(); throw new Error(`${name}: the chain refused it, ${hash}`); }
    s.steps[name] = { ok: true, tx: hash, block: r.blockNumber, gasUsed: String(r.gasUsed), feeWei: String(r.gasUsed * r.gasPrice), seconds: +((Date.now() - t0) / 1000).toFixed(1), ...(r.contractAddress ? { address: r.contractAddress } : {}) };
    save(); say(`ok   ${name}`, hash, `gas ${r.gasUsed}`);
    return s.steps[name];
  };
  // Requests to Primus are remembered too. `--ask-again` in testnet.mjs forgets the ones it never answered.
  const pending = (name) => { const p = ((s.asked ??= {})[name] ??= {}); if (!p.save) Object.defineProperty(p, 'save', { value: save }); return p; };
  const read = async (name, who, handle, want, show = cents) => {
    if (s.steps[name]?.ok) return;
    const t0 = Date.now(), got = await decrypt(connect(who), { pending: pending(name), handle, contractAddress: s.steps['deploy clause'].address, timeoutMs, onStep: (x, d) => say('     ', x, d ? JSON.stringify(d) : '') });
    if (got === undefined) { say(`--   ${name}: nobody can answer in a rehearsal`); return; }
    if (BigInt(got) !== want) throw new Error(`${name}: decrypted ${got}, expected ${want}`);
    s.steps[name] = { ok: true, matchesPlainMaths: true, request: pending(name).tx, seconds: +((Date.now() - t0) / 1000).toFixed(1) }; // never store the amount
    save(); say(`ok   ${name}: decrypted ${show(BigInt(got))}, plain sum ${show(want)}, in ${s.steps[name].seconds} s`); // made-up amounts, shown but never saved
  };
  const deploy = (key, ...args) => step(`deploy ${key}`, async () => { const a = art(NAMES[key], NAMES[key]); return landlord.sendTransaction(await new ethers.ContractFactory(a.abi, a.bytecode.object).getDeployTransaction(...args)); });
  const at = (key, who) => new ethers.Contract(s.steps[`deploy ${key}`].address, art(NAMES[key], NAMES[key]).abi, who);

  // 1. contracts
  await deploy('verifier', attestor);
  await deploy('registry', s.steps['deploy verifier'].address);
  await deploy('clause', s.steps['deploy registry'].address);
  await deploy('token', s.steps['deploy clause'].address);
  const clause = at('clause', landlord), clauseB = at('clause', tenant), registry = at('registry', landlord);

  // 2. the official numbers
  const prove = (month) => step(`BLS proof ${month}`, async () => { const p = typeof proofs[month] === 'function' ? await proofs[month](at) : proofs[month]; return registry.submit(p.proof, p.row); });
  if (!only) for (const month of ['2025-M11', '2026-M11']) await prove(month);

  // An offer cannot be signed once its first date has passed. If an earlier run stopped there, make a new one.
  const OFFER = ['landlord offers', 'tenant reads the amount before signing'];
  if (!only && s.steps[OFFER[0]]?.ok && !s.steps['tenant signs'] && (await provider.getBlock('latest')).timestamp > s.dueAt - 90) {
    (s.expiredOffers ??= []).push({ id: s.id, dueAt: s.dueAt, steps: Object.fromEntries(OFFER.map((k) => [k, s.steps[k]])) });
    for (const k of OFFER) { delete s.steps[k]; delete s.asked?.[k]; }
    delete s.id; delete s.dueAt; save(); say('--   the earlier offer has expired, so the landlord makes a new one');
  }

  // 3. the private amount
  const due = async () => (s.dueAt ??= (await provider.getBlock('latest')).timestamp + delay);
  await step('landlord offers', async () => {
    const sealed = await encryptDirect(connect(landlord), { value: AMOUNT, contractAddress: clause.target, timeoutMs, pending: pending('landlord offers'), onStep: (x, d) => { say('     ', x, d ? JSON.stringify(d) : ''); if (d?.tx) (s.primus ??= []).push({ what: x, tx: d.tx }); save(); } });
    delete s.dueAt;
    const terms = { payer: B, payee: A, token: s.steps['deploy token'].address, currency: '0x555344', decimals: 2, baseMonth: 202511, endsAt: 0, missingMonthRule: 0, steps: [{ dueAt: await due(), indexMonth: 202611, floorPpm: 1_000_000, capPpm: 1_050_000 }] };
    return clause.propose(terms, sealed, { value: await clause.quotePropose() });
  });
  if (!s.id) { // read our own offer's number from its receipt, in case someone else has used the contract
    const logs = (await provider.getTransactionReceipt(s.steps['landlord offers'].tx)).logs.filter((l) => l.address === clause.target).map((l) => clause.interface.parseLog(l));
    s.id = String(logs.find((l) => l?.name === 'Proposed').args.id); save();
  }
  await read('tenant reads the amount before signing', tenant, await clause.amountAt(s.id, 0), AMOUNT);
  if (only === 'fhe') { say('stopped here, as asked. The rest needs the BLS proofs'); return s; }

  await step('tenant signs', async () => clauseB.sign(s.id, await clause.termsHash(s.id)));

  // 4. the raise
  await waitUntil(s.dueAt);
  await step('raise', async () => clause.adjust(s.id, 1, { value: await clause.quoteAdjust() }));
  const a = await clause.adjustment(s.id, 1), plain = (AMOUNT * a.multiplier * 2n + a.divisor) / (2n * a.divisor);
  s.publicSum = { indexNow: Number(a.indexNow), indexBase: Number(a.indexBase), multiplier: Number(a.multiplier), divisor: Number(a.divisor) }; save();
  await read('tenant reads the new amount', tenant, a.amount, plain);
  await read('landlord reads the new amount', landlord, a.amount, plain);
  const nosy = await refusalFor(connect(ethers.Wallet.createRandom().connect(provider)), { handle: a.amount, contractAddress: clause.target });
  if (nosy !== 'ACLNotAllowed') throw new Error('a stranger was not refused for lack of permission: ' + nosy);
  s.stranger = nosy; save(); say('ok   a stranger is refused by Primus:', nosy);

  // 5. the payment check
  const token = at('token', tenant);
  const pay = async (period) => clauseB.pay(s.id, period, { value: await clause.quotePay(await token.quoteTransfer()) }), yesNo = (n) => (n === 1n ? 'yes' : 'no');
  await step('tenant gets too little test money', async () => token.mint(100_000n, { value: await token.quoteMint() }));
  await step('tenant lets the agreement move it', () => token.setOperator(clause.target, 2n ** 48n - 1n));
  await step('tenant pays without enough money', () => pay(202701));
  await read('landlord reads: was the rent covered?', landlord, (await clause.payments(s.id))[0].covered, 0n, yesNo);
  await step('tenant gets more test money', async () => token.mint(400_000n, { value: await token.quoteMint() }));
  await step('tenant pays again', () => pay(202701));
  await read('landlord reads again: was the rent covered?', landlord, (await clause.payments(s.id))[1].covered, 1n, yesNo);
  await read('landlord reads what the first try moved', landlord, (await clause.payments(s.id))[0].amount, 0n);
  await read('landlord reads what the second try moved', landlord, (await clause.payments(s.id))[1].amount, plain);

  // 6. sharing one amount. The accountant's wallet is made from the tenant's key, so there is no third key to keep.
  const accountant = new ethers.Wallet(ethers.id('accountant ' + tenant.privateKey), provider);
  await step('accountant gets gas money', () => landlord.sendTransaction({ to: accountant.address, value: ethers.parseEther('0.002') }));
  await step('tenant shares the new amount with an accountant', () => clauseB.addReader(s.id, 1, accountant.address));
  await read('accountant reads the shared amount', accountant, a.amount, plain);
  const other = await refusalFor(connect(accountant), { handle: await clause.amountAt(s.id, 0), contractAddress: clause.target });
  if (other !== 'ACLNotAllowed') throw new Error('the accountant was not refused the starting amount: ' + other);
  s.accountantAndStartingAmount = other; save(); say('ok   the accountant is refused the starting amount:', other);

  // 7. a month BLS never published is recorded as exactly that
  if (proofs['2025-M10']) {
    await prove('2025-M10');
    const [status, entry] = await registry.entry(await registry.SERIES_ID(), 202510);
    if (status !== 2n || entry.value !== 0n) throw new Error('October 2025 should be recorded as not published');
    s.october2025 = 'not published'; save(); say('ok   October 2025 is recorded as not published, with no number');
  }
  say('done', JSON.stringify(s.publicSum));
  return s;
}
