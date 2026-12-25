// Run a real Primus proof through our actual registry contract, on a private chain. Free, no wallet needed.
//   node script/check-proof.mjs ../tools/proof/proof-2026-M11.json
import { readFileSync } from 'node:fs';
import { ethers } from 'ethers';
import { startChain, artifact, testWallet } from './local.mjs';

export const PRIMUS_KEY = '0x5Ed3176045F68617B0958a61ac1868875C98C14d'; // Primus's current signing key
const { row, proof } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const { provider, stop } = await startChain({ port: 8551 });
try {
  const deploy = async (name, ...args) => { const a = artifact(`${name}.sol`, name); const c = await new ethers.ContractFactory(a.abi, a.bytecode.object, testWallet(0, provider)).deploy(...args); await c.waitForDeployment(); return c; };
  const registry = await deploy('IndexRegistry', (await deploy('PrimusProofVerifier', PRIMUS_KEY)).target);
  const verifierErrors = new ethers.Interface(artifact('PrimusProofVerifier.sol', 'PrimusProofVerifier').abi);
  try {
    const month = await registry.submit.staticCall(proof, row);
    await (await registry.submit(proof, row)).wait();
    const [status, e] = await registry.entry(await registry.SERIES_ID(), month);
    console.log('ACCEPTED by the registry rules:', String(month), ['Unknown', 'Published', 'NotPublished', 'Disputed'][Number(status)], 'value', Number(e.value) / 1000, 'attested', new Date(Number(e.valueFirstSeen || e.missingLastSeen) * 1000).toISOString());
  } catch (e) { console.log('REFUSED:', e.revert?.name ?? verifierErrors.parseError(e.data ?? '0x')?.name ?? e.shortMessage); process.exitCode = 1; }
} finally { stop(); }
