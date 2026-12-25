// THE REAL THING: two parties and one reader use the website on BNB Testnet. Sends real test transactions.
//   KEYS=<path to tools/fhe/.env> OUT=<folder> node test/browser/real-run.mjs [--read-only]
import { ethers } from 'ethers';
import { writeFileSync } from 'node:fs';
import { BASE, browser, derived, keys, node, open } from './wallet.mjs';
const OUT = process.env.OUT, b = await browser(), { landlord, tenant } = keys(), auditor = derived(landlord, 'auditor'), t0 = Date.now(), lines = [];
const say = (...x) => { const l = `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s ${x.join(' ')}`; lines.push(l); console.log(l); };
const AMOUNTS = ['200000', '207354', '2,000.00', '2,073.54', '2000.00', '2073.54', (200000).toString(16).padStart(64, '0'), (207354).toString(16).padStart(64, '0')];
// Six digits inside a long hex string are not an amount; a full 32-byte word is.
const tells = (t) => AMOUNTS.some((a) => new RegExp(a.length > 60 ? a : `(?<![0-9a-fx])${a.replaceAll('.', '\\.')}(?![0-9a-f])`, 'i').test(t));
for (const bad of ['{"amount":207354}', 'amount=2073.54', 'decrypted $2,073.54', '0x' + (207354).toString(16).padStart(64, '0')]) if (!tells(bad)) throw new Error('the leak check would miss: ' + bad);
if (tells('0x' + '00'.repeat(31) + '20' + '00'.repeat(32))) throw new Error('the leak check raises false alarms');
/** Looks at everything the page sent, printed or kept. Our own public mint of 500,000 is not an amount from the agreement. */
async function leaks(s, who) {
  const kept = await s.page.evaluate(async () => ({ local: JSON.stringify(localStorage), session: JSON.stringify(sessionStorage), db: (await indexedDB.databases()).map((d) => d.name), cookies: document.cookie, url: location.href }));
  const found = [...s.log.requests.map((r) => r.url + ' ' + r.body), ...s.log.console, JSON.stringify(kept)].filter(tells);
  const hosts = [...new Set(s.log.requests.map((r) => new URL(r.url).host))];
  if (found.length || kept.local !== '{}' || kept.session !== '{}' || kept.db.length || kept.cookies) throw new Error(`${who}: something leaked or was kept ` + JSON.stringify({ found: found.map((f) => f.slice(0, 200)), kept }));
  say(`ok   ${who}: no amount in ${s.log.requests.length} requests, the console, the address or storage. Contacted only`, hosts.join(', '));
}
const shown = (page) => page.locator('[id^=v-]').allTextContents();
const show = async (s, which) => { const t = Date.now(); await s.page.getByRole('button', { name: which }).click({ timeout: 25000 }); await s.page.locator('[id^=v-]').first().waitFor({ timeout: 80000 }); return ((Date.now() - t) / 1000).toFixed(1) + ' s'; };
let code = 1; const look = process.argv.includes('--read-only'), ID = look ? Number(process.env.ID ?? 2) : 1; // payments go to No. 1, never to the example that visitors see
try {
  if ((await node.getBalance(auditor.address)) < ethers.parseEther('0.0005')) { const tx = await landlord.sendTransaction({ to: auditor.address, value: ethers.parseEther('0.001') }); await tx.wait(); say('     auditor gets gas money', tx.hash); }

  if ((await node.getBalance(tenant.address)) < ethers.parseEther('0.002')) { const tx = await landlord.sendTransaction({ to: tenant.address, value: ethers.parseEther('0.004') }); await tx.wait(); say('     tenant gets gas money', tx.hash); }
  if (look) { // no payment, no sharing: opens the amounts and looks for leaks
    for (const [who, wallet] of [['tenant', tenant], ['landlord', landlord], ...(ID === 1 ? [['auditor', auditor]] : [])]) { const s = await open(b, { wallet }); await s.page.goto(`${BASE}/agreement/${ID}`); say(`ok   ${who} opens in`, await show(s, /new amount/), 'and sees', (await shown(s.page)).join(', ')); await leaks(s, who); }
    say('done'); await b.close(); process.exit(0);
  }

  // The tenant pays, and only then learns whether it was enough.
  const a = await open(b, { wallet: tenant }); let ask = 'money';
  await a.page.route(/publicnode|bnbchain/, async (route) => { // pretend once that permission and money are missing, so that both buttons get used for real
    const sent = JSON.parse(route.request().postData()), list = Array.isArray(sent) ? sent : [sent]; const zero = { money: '0x344ff101', permission: '0xb6363cf2' }[ask]; if (!zero || !list.some((q) => q.method === 'eth_call' && q.params[0].data.startsWith(zero))) return route.continue();
    const r = await route.fetch(), got = await r.json(), out = Array.isArray(got) ? got : [got]; for (const q of list) if (q.method === 'eth_call' && q.params[0].data.startsWith(zero)) out.find((x) => x.id === q.id).result = '0x' + '0'.repeat(64); await route.fulfill({ response: r, json: Array.isArray(got) ? out : out[0] });
  });
  await a.page.goto(`${BASE}/agreement/${ID}`); const rows = a.page.getByText(/^Payment for/); await rows.first().waitFor(); const before = await rows.count();
  await a.page.getByRole('button', { name: 'Make a payment' }).click();
  const get = a.page.getByRole('button', { name: /^Get .* in test dollars/ }); await get.waitFor({ timeout: 20000 }); ask = 'permission'; await get.click(); await a.page.getByText('You have test dollars now').waitFor({ timeout: 60000 }); say('ok   tenant gets test dollars, on the website', a.log.sent.at(-1));
  const allow = a.page.getByRole('button', { name: 'Allow it for one hour' }); await allow.waitFor({ timeout: 20000 }); ask = ''; await allow.click();
  await a.page.getByText('may move your test dollars for one hour').waitFor({ timeout: 60000 }); say('ok   tenant gives permission for one hour, on the website', a.log.sent.at(-1));
  await a.page.getByLabel('Which month is this payment for?').selectOption('202702'); await a.page.getByRole('button', { name: 'Pay the amount now due' }).click();
  await a.page.getByText('Your payment is recorded').waitFor({ timeout: 70000 }); if ((await rows.count()) !== before + 1) throw new Error('the new payment is not listed'); say('ok   tenant pays, on the website', a.log.sent.at(-1));
  say('ok   tenant opens everything in', await show(a, /new amount/)); const v = await shown(a.page); if (v[0] !== '$2,000.00' || v[1] !== '$2,073.54' || v.at(-1) !== '$2,073.54') throw new Error('wrong amounts ' + v);
  await a.page.getByText('It covered the amount due').last().waitFor(); say('ok   decrypted:', v.join(', '), '(made-up amounts)'); await a.page.screenshot({ path: `${OUT}/real-tenant.png`, fullPage: true });
  const n = a.log.sent.length; await a.page.getByRole('button', { name: 'Hide the amounts' }).click(); if ((await shown(a.page)).length) throw new Error('hiding did not hide'); await a.page.getByRole('button', { name: /starting amount/ }).click(); await a.page.locator('#v-start').waitFor(); if (a.log.sent.length !== n) throw new Error('showing again sent something'); say('ok   hiding hides, and showing again is free');
  await leaks(a, 'tenant'); await a.page.reload(); await a.page.getByRole('button', { name: /new amount/ }).waitFor({ timeout: 25000 }); if ((await a.page.locator('main').innerText()).includes('2,073')) throw new Error('an amount survived a reload'); say('ok   reloading the page forgets the amounts');

  // The landlord reads too, then shares one amount.
  const l = await open(b, { wallet: landlord, viewport: { width: 390, height: 844 } }); await l.page.goto(`${BASE}/agreement/${ID}`);
  say('ok   landlord opens everything on a phone-sized screen in', await show(l, /new amount/)); await l.page.screenshot({ path: `${OUT}/real-landlord-390.png`, fullPage: true });
  await l.page.getByRole('button', { name: 'Share one amount' }).click(); const already = await l.page.getByText('The new amount: you already shared it').count();
  if (!already) { await l.page.getByLabel('The new amount').check(); await l.page.getByLabel('Who may read it?').fill(auditor.address); await l.page.getByRole('button', { name: /^Let 0x/ }).click(); await l.page.getByText('Shared. They can read this amount now.').waitFor({ timeout: 70000 }); say('ok   landlord shares the new amount, on the website', l.log.sent.at(-1)); } else say('--   landlord had already shared the new amount');
  await leaks(l, 'landlord');

  // The auditor may read that one amount and nothing else.
  const r = await open(b, { wallet: auditor }); await r.page.goto(`${BASE}/agreement/${ID}`); await r.page.getByText('One of the parties shared an amount with you').waitFor({ timeout: 25000 });
  say('ok   auditor opens it in', await show(r, /new amount/)); const got = await shown(r.page); if (got.length !== 1 || got[0] !== '$2,073.54') throw new Error('auditor sees ' + got);
  const no = await r.page.getByText('This wallet may not read this amount').count(); if (no < 1 || (await r.page.getByRole('button', { name: /payment|starting amount/ }).count())) throw new Error('auditor is offered more'); say('ok   auditor sees only that amount. Lines still hidden:', no); await r.page.screenshot({ path: `${OUT}/real-auditor.png`, fullPage: true }); await leaks(r, 'auditor');
  code = 0; say('done');
} catch (e) { say('FAILED', e.message.split('\n').slice(0, 2).join(' ')); for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${OUT}/real-FAIL-${Date.now()}.png`, fullPage: true }).catch(() => {}); }
writeFileSync(`${OUT}/website-run.txt`, lines.join('\n') + '\n'); await b.close(); process.exit(code);
