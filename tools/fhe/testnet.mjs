// The REAL run on BNB Testnet (chain 97). Test money only.
//   node testnet.mjs                 checks everything and shows the cost. Sends nothing
//   node testnet.mjs --send --fhe    real run of the private half only: needs no BLS proofs
//   node testnet.mjs --send          real run of the whole story: needs both proofs from ../proof
//   node testnet.mjs --send --simulated-proofs   REAL encryption, SIMULATED proofs: real BLS numbers, but signed by our own
//                                    landlord wallet, not by Primus. Uses its own contracts and its own progress file
//   add --ask-again                  if Primus never answered, send those requests again. Costs a little more
//   STATE_FILE, PROOF_DIR, ENV_FILE  where to keep progress, find proofs and find the keys
import dotenv from 'dotenv';
import { ethers } from 'ethers';
import { existsSync, readFileSync } from 'node:fs';
import { NoAnswer, NotReady } from './direct.mjs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { open, play } from './story.mjs';

dotenv.config({ path: process.env.ENV_FILE ?? new URL('.env', import.meta.url), quiet: true });
const PRIMUS_KEY = '0x5Ed3176045F68617B0958a61ac1868875C98C14d', PROOFS = process.env.PROOF_DIR ?? new URL('../proof/', import.meta.url);
const send = process.argv.includes('--send'), only = process.argv.includes('--fhe') ? 'fhe' : undefined, simulated = process.argv.includes('--simulated-proofs');
const MODE = simulated ? 'SIMULATED: signed by our own landlord wallet, not by Primus' : 'PRIMUS', here = path.dirname(fileURLToPath(import.meta.url));
const provider = new ethers.JsonRpcProvider(process.env.RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com', 97, { staticNetwork: true });
const t0 = Date.now(), say = (...x) => console.log(simulated ? '[SIMULATED PROOF, REAL ENCRYPTION]' : '[BNB TESTNET]', ((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...x), E = ethers.formatEther;
let code = 1;
try {
  const { LANDLORD_KEY, TENANT_KEY } = process.env;
  if (!LANDLORD_KEY || !TENANT_KEY) throw new Error('no wallets yet. Run: node new-wallet.mjs');
  if (BigInt(await provider.send('eth_chainId', [])) !== 97n) throw new Error('this is not BNB Testnet');
  const [landlord, tenant] = [LANDLORD_KEY, TENANT_KEY].map((k) => new ethers.Wallet(k, provider));
  const proofs = {};
  for (const m of ['2025-M11', '2026-M11', '2025-M10']) { const f = typeof PROOFS === 'string' ? `${PROOFS}/proof-${m}.json` : new URL(`proof-${m}.json`, PROOFS); if (existsSync(f)) proofs[m] = JSON.parse(readFileSync(f, 'utf8')); }
  if (simulated) {
    const contracts = path.resolve(here, '../../contracts'), { simulateProof } = await import(pathToFileURL(path.join(contracts, 'script/local.mjs')));
    const bls = JSON.parse(readFileSync(path.join(contracts, 'test/fixtures/bls-v1-2026-12-24.json'), 'utf8'));
    for (const [y, m] of [[2025, 'M11'], [2026, 'M11']]) proofs[`${y}-${m}`] = async (at) => { const p = await simulateProof({ verifier: at('verifier', provider), registry: at('registry', provider), attestor: landlord }, bls, y, m, Date.now() - 60_000); return { proof: p.attestation, row: p.row }; };
  }
  const [a, b] = await Promise.all([provider.getBalance(landlord.address), provider.getBalance(tenant.address)]);
  say('landlord', landlord.address, E(a), 'test BNB'); say('tenant  ', tenant.address, E(b), 'test BNB');
  say('BLS proofs ready:', simulated ? MODE : Object.keys(proofs).join(', ') || 'none');
  const need = ethers.parseEther('0.01');
  if (!send) { say('nothing sent. One full run costs about 0.004 test BNB. 0.02 leaves room for retries. Add --send for the real run'); code = 0; }
  else {
    if (a < need) throw new Error(`the landlord wallet needs at least ${E(need)} test BNB`);
    if (!only && !(proofs['2025-M11'] && proofs['2026-M11'])) throw new Error('both BLS proofs are needed. Use --fhe to run the private half alone');
    const state = open(process.env.STATE_FILE ?? path.join(here, simulated ? 'simulated-proof-state.json' : 'testnet-state.json'));
    // Contracts that trust our own signature must never be mixed up with the ones that trust Primus.
    const was = state.s.proofs ?? (Object.keys(state.s.steps).length ? 'PRIMUS' : MODE);
    if (was !== MODE) throw new Error(`this progress file belongs to a run with other proofs (${was})`);
    state.s.proofs = MODE; state.save();
    if (process.argv.includes('--ask-again')) { state.s.abandoned = [...(state.s.abandoned ?? []), state.s.asked ?? {}]; state.s.asked = {}; state.save(); }
    if (b < ethers.parseEther('0.002')) { const tx = await landlord.sendTransaction({ to: tenant.address, value: ethers.parseEther('0.0025') }); await tx.wait(); say('ok   tenant gets its share', tx.hash); }
    await play({ provider, landlord, tenant, attestor: simulated ? landlord.address : PRIMUS_KEY, delay: 120, proofs, state, say, only, waitUntil: async (ts) => { for (;;) { const now = (await provider.getBlock('latest')).timestamp; if (now >= ts) return; say(`     the raise is due in ${ts - now} s`); await new Promise((r) => setTimeout(r, Math.min(ts - now, 30) * 1000)); } } });
    say('spent', E(a + b - (await provider.getBalance(landlord.address)) - (await provider.getBalance(tenant.address))), 'test BNB');
    code = 0;
  }
} catch (e) { say(e instanceof NoAnswer || e instanceof NotReady ? 'REAL RESULT: the request is on the chain, but Primus did not answer in time. Run again to keep waiting for the same request.' : 'STOPPED:', e.shortMessage ?? e.message); }
provider.destroy(); setTimeout(() => process.exit(code), 300);
