// LOCAL SIMULATION. Starts a private chain on this computer and puts our contracts on it.
// Nothing is encrypted and no proof is real: amounts are plain numbers inside a simulator, and index proofs are
// signed with a test key. The index numbers themselves are real, from a saved BLS response.
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ethers } from 'ethers';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const artifact = (file, name) => JSON.parse(readFileSync(path.join(root, 'out', file, `${name}.json`), 'utf8'));
export const LABEL = 'LOCAL SIMULATION';
export const ACCESS = '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512';
export const EXECUTOR = '0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9';
// Anvil's well-known test keys. Anyone can use them, so they must never hold real money.
const MNEMONIC = 'test test test test test test test test test test test junk';
export const testWallet = (i, provider) => new ethers.NonceManager(ethers.HDNodeWallet.fromPhrase(MNEMONIC, undefined, `m/44'/60'/0'/0/${i}`).connect(provider));

export async function startChain({ port = 8545, timestamp } = {}) {
  const pkg = `${process.platform}-${process.arch === 'arm64' ? 'arm64' : 'amd64'}`;
  const bin = path.join(root, 'node_modules', '@foundry-rs', `anvil-${pkg}`, 'bin', process.platform === 'win32' ? 'anvil.exe' : 'anvil');
  if (!existsSync(bin)) throw new Error('anvil is not installed. Run: npm ci --ignore-scripts');
  const args = ['--port', String(port), '--chain-id', '31337', '--silent'];
  if (timestamp) args.push('--timestamp', String(timestamp));
  const child = spawn(bin, args, { stdio: 'ignore' });
  const provider = new ethers.JsonRpcProvider(`http://127.0.0.1:${port}`, 31337, { staticNetwork: true, cacheTimeout: -1 });
  for (let i = 0; ; i++) {
    try { await provider.send('eth_chainId', []); break; } catch (e) { if (i > 50) { child.kill(); throw e; } await new Promise((r) => setTimeout(r, 100)); }
  }
  return { provider, stop: () => { provider.destroy(); child.kill(); } };
}

export async function deployLocal(provider) {
  const deployer = testWallet(9, provider);
  const deploy = async (file, name, ...args) => {
    const a = artifact(file, name);
    const c = await new ethers.ContractFactory(a.abi, a.bytecode.object, deployer).deploy(...args);
    await c.waitForDeployment();
    return c;
  };
  // The simulator lives at the addresses Primus documents for local chains.
  for (const [name, at, arg] of [['SimulatedAccess', ACCESS, EXECUTOR], ['SimulatedExecutor', EXECUTOR, ACCESS]]) {
    const c = await deploy('SimulatedPrimusFHE.sol', name, arg);
    await provider.send('anvil_setCode', [at, await provider.getCode(c.target)]);
  }
  const attestor = ethers.HDNodeWallet.fromPhrase(MNEMONIC, undefined, "m/44'/60'/0'/0/8");
  const verifier = await deploy('PrimusProofVerifier.sol', 'PrimusProofVerifier', attestor.address); // a test signer
  const registry = await deploy('IndexRegistry.sol', 'IndexRegistry', verifier.target);
  const clause = await deploy('IndexClause.sol', 'IndexClause', registry.target);
  const token = await deploy('TestDollar.sol', 'TestDollar', clause.target);
  const fhe = new ethers.Contract(EXECUTOR, artifact('SimulatedPrimusFHE.sol', 'SimulatedExecutor').abi, provider);
  return { verifier, registry, clause, token, fhe, attestor };
}

/** A proof-shaped message for one month of a saved BLS response, signed by the local test key. */
export async function simulateProof({ verifier, registry, attestor }, bls, year, period, atMs) {
  const rows = bls.Results.series[0].data;
  const n = rows.findIndex((r) => r.year === String(year) && r.period === period);
  if (n < 0) throw new Error(`BLS lists no ${period} ${year}`);
  const at = (f) => `$.Results.series[0].data[${n}].${f}`;
  const a = {
    recipient: ethers.ZeroAddress,
    request: { url: await registry.SOURCE_URL(), header: '', method: 'GET', body: '' },
    reponseResolve: [['seriesID', '$.Results.series[0].seriesID'], ...['year', 'period', 'value'].map((f) => [f, at(f)])].map(([keyName, parsePath]) => ({ keyName, parseType: '', parsePath })),
    data: JSON.stringify({ seriesID: bls.Results.series[0].seriesID, year: rows[n].year, period: rows[n].period, value: rows[n].value }),
    attConditions: '', // filled in below, in the exact form Primus writes
    timestamp: BigInt(atMs), additionParams: '{"algorithmType":"proxytls"}',
    attestors: [{ attestorAddr: attestor.address, url: 'local test key' }], signatures: [],
  };
  a.attConditions = JSON.stringify(a.reponseResolve.map((f) => ({ op: 'REVEAL_STRING', field: f.parsePath, reveal_id: f.keyName })));
  a.signatures = [attestor.signingKey.sign(await verifier.encodeAttestation(a)).serialized];
  return { attestation: a, row: n };
}
