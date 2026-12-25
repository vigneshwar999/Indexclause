// Make two new test-only wallets: the landlord (who also pays for setup) and the tenant.
// Saves the keys to .env and prints only the public addresses. Never overwrites a key that is already there.
//   ENV_FILE=<path> node new-wallet.mjs     to keep the keys somewhere else
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ethers } from 'ethers';
const file = process.env.ENV_FILE ?? new URL('.env', import.meta.url);
const old = existsSync(file) ? readFileSync(file, 'utf8') : '';
const have = (name) => old.match(new RegExp(`^${name}=(0x[0-9a-fA-F]{64})\\s*$`, 'm'))?.[1];
const wallets = Object.fromEntries(['LANDLORD_KEY', 'TENANT_KEY'].map((n) => [n, have(n) ? new ethers.Wallet(have(n)) : ethers.Wallet.createRandom()]));
const isNew = !have('LANDLORD_KEY') || !have('TENANT_KEY');
if (isNew) writeFileSync(file, Object.entries(wallets).map(([n, w]) => `${n}=${w.privateKey}\n`).join(''), { mode: 0o600 });
console.log(isNew ? 'New test wallets. The keys are saved and not shown.' : 'These test wallets already exist:');
console.log('landlord', wallets.LANDLORD_KEY.address, ' <- send 0.02 TEST BNB here, on BNB Smart Chain Testnet. Never send real BNB');
console.log('tenant  ', wallets.TENANT_KEY.address, '    gets its share from the landlord');
