// Spike C, step 1: can Primus's hosted service encrypt an amount for BNB Testnet (97) today?
// Needs no wallet, key or gas. Uses a made-up amount and placeholder addresses.
// Prints the raw result or the raw error. Never falls back to mock mode.
import { ethers } from 'ethers';
import { FheTransformSDK, FheType } from '@primuslabs/fhetransform-sdk';

const RPC = process.env.RPC_URL ?? 'https://bsc-testnet-rpc.publicnode.com';
const placeholder = (label) => ethers.getAddress('0x' + ethers.id(label).slice(-40));
const contractAddress = placeholder('IndexClause spike contract');
const userAddress = placeholder('IndexClause spike user');

const t0 = Date.now();
const at = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
const provider = new ethers.JsonRpcProvider(RPC, 97, { staticNetwork: true });
const sdk = new FheTransformSDK({
  provider,
  onEvent: (e) => console.log(at(), e.type, e.durationMs !== undefined ? `${e.durationMs} ms` : ''),
});
console.log('started', new Date().toISOString(), 'mock mode:', sdk.isMock());

const limit = setTimeout(() => { console.log(at(), 'RESULT: no answer within 100 s'); process.exit(2); }, 100_000);
try {
  const r = await sdk.encrypt({
    payloads: { value: 200000n, fheType: FheType.ve_uint64 },
    contractAddress,
    userAddress,
    options: { onJazzProgress: (p) => console.log(at(), 'service:', JSON.stringify(p, (k, v) => (typeof v === 'bigint' ? String(v) : v))?.slice(0, 300)) },
  });
  console.log(at(), 'RESULT: encrypted. handle', r.encryptedValues.handle, 'proof bytes', (r.encryptedValues.data.length - 2) / 2);
  process.exitCode = 0;
} catch (e) {
  console.log(at(), 'RESULT: failed');
  const seen = new Set();
  for (let x = e, d = 0; x && d < 5 && !seen.has(x); x = x.cause, d++) {
    seen.add(x);
    console.log('  '.repeat(d) + `[${x.name ?? typeof x}] code=${x.code ?? '-'} ${String(x.message ?? x).slice(0, 700)}`);
    if (x.details || x.context) console.log('  '.repeat(d) + 'details', JSON.stringify(x.details ?? x.context, (k, v) => (typeof v === 'bigint' ? String(v) : v))?.slice(0, 700));
  }
  process.exitCode = 1;
} finally {
  clearTimeout(limit);
  setTimeout(() => process.exit(), 200);
}
