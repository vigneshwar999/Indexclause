// REHEARSAL on a private copy of BNB Testnet. Costs nothing and changes nothing on the real chain.
// It runs the same story as testnet.mjs against Primus's real contracts. Two stand-ins are used: one answers for the
// machines that vouch for encrypted amounts, one signs the BLS proofs. Nobody can stand in for the key holders, so no
// amount is decrypted here. It does NOT show that Primus's machines are awake. Only a real run can.
import { ethers } from 'ethers';
import { readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decryptDirect, NoAnswer } from './direct.mjs';
import { open, play } from './story.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), contracts = path.resolve(here, '../../contracts');
const { simulateProof } = await import(`file://${contracts.replace(/\\/g, '/').replace(/^([A-Z]:)/i, '/$1')}/script/local.mjs`);
const bls = JSON.parse(readFileSync(path.join(contracts, 'test/fixtures/bls-v1-2026-12-24.json'), 'utf8'));
const pkg = `${process.platform}-${process.arch === 'arm64' ? 'arm64' : 'amd64'}`;
const child = spawn(path.join(contracts, 'node_modules/@foundry-rs', `anvil-${pkg}`, 'bin', process.platform === 'win32' ? 'anvil.exe' : 'anvil'), ['--fork-url', process.env.RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com', '--port', '8549', '--silent'], { stdio: 'ignore' });
const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8549', 97, { staticNetwork: true, cacheTimeout: -1, pollingInterval: 100 });
const t0 = Date.now(), say = (...x) => console.log('[REHEARSAL]', ((Date.now() - t0) / 1000).toFixed(0).padStart(3) + 's', ...x), STATE = path.join(here, 'rehearsal-state.json');
const rich = (a) => provider.send('anvil_setBalance', [a, '0x56BC75E2D63100000']);
let code = 1, on = true;
try {
  for (let i = 0; ; i++) { try { await provider.send('eth_chainId', []); break; } catch (e) { if (i > 100) throw e; await new Promise((r) => setTimeout(r, 100)); } }
  const [landlord, tenant, standIn] = [0, 1, 2].map(() => ethers.Wallet.createRandom().connect(provider));
  for (const w of [landlord, tenant, standIn]) await rich(w.address);
  const ex = new ethers.Contract('0xfA1f2CF8B46BA9D0FCa7b6AD484dc69E4A0E1ceb', ['function getSpaceBridgeConfigAddress() view returns (address)', 'function getCiphertextVerificationAddress() view returns (address)', 'function getChainKeys(uint256[]) view returns (uint8[])'], provider);
  const cfg = new ethers.Contract(await ex.getSpaceBridgeConfigAddress(), ['function owner() view returns (address)', 'function updateAlphatrions((address,address,string)[],uint256)'], provider), owner = await cfg.owner();
  await rich(owner); await provider.send('anvil_impersonateAccount', [owner]);
  await (await cfg.connect(new ethers.JsonRpcSigner(provider, owner)).updateAlphatrions([[standIn.address, standIn.address, 'stand-in']], 1)).wait();

  // Stand-in for the machines that vouch for encrypted amounts.
  const cv = new ethers.Contract(await ex.getCiphertextVerificationAddress(), ['event VerifyProofRequest(uint256 indexed zkProofId,uint256 indexed chainId,address contractAddress,address userAddress,bytes ciphertextWithZKProof,bytes extraData)', 'function respondVerifyProof(uint256,bytes32[],bytes,bytes)'], standIn);
  const [key] = await ex.getChainKeys([97]), from = await provider.getBlockNumber(), seen = new Set();
  const answering = (async () => { while (on) { for (const l of await cv.queryFilter(cv.filters.VerifyProofRequest(), from, 'latest').catch(() => [])) {
    const { zkProofId, contractAddress, userAddress } = l.args;
    if (seen.has(zkProofId)) continue; seen.add(zkProofId);
    const handle = ethers.toBeHex((BigInt(ethers.id('sealed ' + zkProofId)) >> 96n << 96n) | (BigInt(key) << 24n) | (4n << 8n) | 1n, 32);
    const sig = await standIn.signTypedData({ name: 'CiphertextVerification', version: '1', chainId: 97, verifyingContract: cv.target }, { CiphertextVerificationSignData: [{ name: 'ctHandles', type: 'bytes32[]' }, { name: 'userAddress', type: 'address' }, { name: 'contractAddress', type: 'address' }, { name: 'chainId', type: 'uint256' }, { name: 'extraData', type: 'bytes' }] }, { ctHandles: [handle], userAddress, contractAddress, chainId: 97, extraData: '0x00' });
    await (await cv.respondVerifyProof(zkProofId, [handle], sig, '0x00')).wait(); } await new Promise((r) => setTimeout(r, 250)); } })();

  // Stand-in for the compute nodes: post a made-up result, so that Primus's real contract will consider a request.
  let digests;
  const post = async (handle, user, contractAddress) => {
    if (!digests) {
      const calls = (t) => [t, ...(t.calls ?? []).flatMap(calls)], sel = (f) => ethers.id(f).slice(0, 10);
      const t = await provider.send('debug_traceCall', [{ to: '0x979A0Ccee4546dCDd0234db28cFf1A06DE2eb4d7', data: new ethers.Interface(['function isUserDecryptionReady(address,(bytes32,address)[],bytes) view returns (bool)']).encodeFunctionData('isUserDecryptionReady', [user, [[handle, contractAddress]], '0x00']) }, 'latest', { tracer: 'callTracer' }]);
      digests = calls(t).find((c) => [sel('isCiphertextDigestAdded(bytes32)'), sel('isCiphertextDigestAdded(bytes32[])')].includes(c.input?.slice(0, 10)))?.to;
      if (!digests) throw new Error('could not find where Primus keeps finished results');
    }
    const c = new ethers.Contract(digests, ['function addCiphertextDigest(bytes32,bytes32)', 'function isCiphertextDigestAdded(bytes32) view returns (bool)'], standIn);
    if (!(await c.isCiphertextDigestAdded(handle))) await (await c.addCiphertextDigest(handle, ethers.id('made up'))).wait();
  };
  const decrypt = async (who, o) => { // the real contract must accept the request; then nobody answers
    await post(o.handle, who.signer.address, o.contractAddress);
    const e = await decryptDirect(who, { ...o, timeoutMs: 1000, onStep: () => {} }).then(() => null, (x) => x);
    if (e instanceof NoAnswer) { say('ok   Primus\'s real contract accepted this reader\'s request'); return undefined; }
    throw e ?? new Error('someone answered');
  };
  const proof = (y, m) => async (at) => { const p = await simulateProof({ verifier: at('verifier', provider), registry: at('registry', provider), attestor: standIn }, bls, y, m, Date.now() - 60_000); return { proof: p.attestation, row: p.row }; };
  const run = { provider, landlord, tenant, attestor: standIn.address, proofs: { '2025-M11': proof(2025, 'M11'), '2026-M11': proof(2026, 'M11'), '2025-M10': proof(2025, 'M10') }, say, decrypt, waitUntil: async (ts) => { if ((await provider.getBlock('latest')).timestamp >= ts) return; await provider.send('evm_setNextBlockTimestamp', [ts]); await provider.send('evm_mine', []); } };

  rmSync(STATE, { force: true });
  say('--- run 1: the private half only');
  await play({ ...run, state: open(STATE), only: 'fhe' });
  say('--- an hour passes, then run 2 carries on from the saved file');
  const spentBefore = await provider.getTransactionCount(landlord.address);
  await provider.send('evm_increaseTime', [3600]); await provider.send('evm_mine', []);
  const s = await play({ ...run, state: open(STATE) });
  if (s.expiredOffers?.length !== 1) throw new Error('the expired offer was not replaced');
  say('--- run 3: everything is done, so nothing may be sent');
  const n = await provider.getTransactionCount(landlord.address);
  await play({ ...run, decrypt: async () => undefined, state: open(STATE) });
  if ((await provider.getTransactionCount(landlord.address)) !== n) throw new Error('a finished step was sent again');
  say('ok   nothing was sent twice. Landlord transactions:', spentBefore, 'then', n);

  if (s.stranger !== 'ACLNotAllowed') throw new Error('the stranger check did not run');
  const asks = Object.values(s.asked ?? {}).filter((x) => x.tx).length;
  const sent = async () => (await provider.getTransactionCount(tenant.address)) + ':' + (await provider.getTransactionCount(landlord.address)), twice = await sent();
  await play({ ...run, state: open(STATE) }); // the readers ask again, as after a real "no answer"
  if ((await sent()) !== twice) throw new Error('a request that was still waiting was sent again');
  say('ok   a restart waits for the', asks, 'requests already sent instead of paying again');
  const gas = Object.values(s.steps).reduce((t, x) => t + BigInt(x.gasUsed ?? 0), 0n); say('gas for our own steps, one pass', String(gas));
  // Look at every saved value, and name the place, so that a fee that merely contains the digits is not mistaken for one.
  const leaves = (o, at = '') => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => leaves(v, `${at}/${k}`)) : [[at, String(o)]]);
  const all = leaves(JSON.parse(readFileSync(STATE, 'utf8'))), amounts = ['200000', '207354', '2000', '2000.00', '2073.54'];
  say('saved values that only contain the digits:', all.filter(([, v]) => amounts.some((x) => v.includes(x)) && !amounts.includes(v)).map(([k, v]) => `${k}=${v.slice(0, 24)}`).join(', ') || 'none');
  const leak = all.filter(([, v]) => amounts.includes(v));
  if (leak.length) throw new Error('an amount was written to the saved file: ' + JSON.stringify(leak));
  say('ok   no amount in the saved file'); code = 0;
  on = false; await answering;
} catch (e) { console.error('[REHEARSAL] FAIL', e.shortMessage ?? e.message, e.error?.message ?? '', e.data ?? '', (e.stack ?? '').split('\n').slice(1, 4).join('\n')); } finally { on = false; rmSync(STATE, { force: true }); provider.destroy(); child.kill(); setTimeout(() => process.exit(code), 300); }
