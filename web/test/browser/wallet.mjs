// A stand-in wallet for browser tests. The page sees a normal wallet; the key stays in this Node process and never enters the page.
// It signs only for BNB Testnet, with the test wallets from tools/fhe/.env.
import { chromium } from 'playwright-core';
import { ethers } from 'ethers';
import { readFileSync } from 'node:fs';
export const BASE = process.env.BASE ?? 'http://localhost:3300';
export const node = new ethers.JsonRpcProvider('https://bsc-testnet-rpc.publicnode.com', 97, { staticNetwork: true });
export function keys() {
  const env = Object.fromEntries(readFileSync(process.env.KEYS, 'utf8').split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
  return { landlord: new ethers.Wallet(env.LANDLORD_KEY, node), tenant: new ethers.Wallet(env.TENANT_KEY, node) };
}
export const derived = (w, label) => new ethers.Wallet(ethers.id(label + " " + w.privateKey), node);
export const browser = () => chromium.launch({ channel: 'chrome', headless: true });

/** `rules` lets a test misbehave: { chain, connected, rejectSign, rejectSend, balance, neverMine } */
export async function open(b, { wallet, rules = {}, viewport = { width: 1440, height: 1000 }, locale = 'en-US', scale = 1 } = {}) {
  const context = await b.newContext({ viewport, locale, deviceScaleFactor: scale }), page = await context.newPage(), log = { console: [], sent: [], requests: [], bad: [] };
  page.on('console', (m) => log.console.push(`${m.type()}: ${m.text()}`)); page.on('pageerror', (e) => log.console.push('pageerror: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 400) log.bad.push(r.status() + ' ' + r.url()); }); if (rules.firstNodeDown || process.env.FIRST_NODE_DOWN) await page.route(/publicnode/, (r) => r.abort());
  page.on('request', (r) => log.requests.push({ url: r.url(), body: r.postData() ?? '' }));
  if (wallet) {
    const state = { chain: rules.chain ?? 97, connected: rules.connected ?? true };
    const fail = (code, message) => { throw Object.assign(new Error(message), { code }); };
    const handle = async ({ method, params = [] }) => {
      if (method === 'eth_requestAccounts') { state.connected = true; return [wallet.address]; }
      if (method === 'eth_accounts') return state.connected ? [wallet.address] : [];
      if (method === 'eth_chainId') return ethers.toQuantity(state.chain);
      if (method === 'wallet_switchEthereumChain') { state.chain = Number(params[0].chainId); return null; }
      if (method === 'eth_signTypedData_v4') { if (rules.rejectSign) fail(4001, 'User rejected'); const d = JSON.parse(params[1]); delete d.types.EIP712Domain; return wallet.signTypedData(d.domain, d.types, d.message); }
      if (method === 'eth_sendTransaction') {
        if (rules.rejectSend) fail(4001, 'User rejected'); if (rules.poor) fail(-32000, 'insufficient funds for gas * price + value'); if (state.chain !== 97) fail(-32000, 'wrong chain');
        if (rules.neverMine) return '0x' + 'ab'.repeat(32);
        const t = params[0], tx = await wallet.sendTransaction({ to: t.to, data: t.data, value: t.value ?? 0 }); log.sent.push(tx.hash); return tx.hash;
      }
      return node.send(method, params);
    };
    await context.exposeBinding('__wallet', async (_s, r) => { try { return { ok: await handle(r) }; } catch (e) { return { error: { code: e.code, message: e.message } }; } });
    await page.addInitScript(() => { window.ethereum = { request: async (r) => { const x = await window.__wallet(r); if (x.error) throw Object.assign(new Error(x.error.message), { code: x.error.code }); return x.ok; }, on() {}, removeListener() {} }; });
  }
  return { page, log, context };
}
