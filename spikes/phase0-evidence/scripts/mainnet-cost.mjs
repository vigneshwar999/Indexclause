// Read-only: what would a tiny FHE test on BNB mainnet cost? Sends nothing.
import { ethers } from 'ethers';
const p = new ethers.JsonRpcProvider('https://bsc-rpc.publicnode.com', 56, { staticNetwork: true, batchMaxCount: 1 });
const EX = '0x12964221F412e3e52F5f0C9592781904266dd9B4', ACL = '0x3fE3B494Ae2d54fdee94C9fe60365024a44742AE';
const ex = new ethers.Contract(EX, ['function getAllOpPrices() view returns(tuple(uint8 op,uint256 price)[])', 'function getACLAddress() view returns(address)', 'function getVersion() pure returns(string)', 'function owner() view returns(address)'], p);
const [prices, acl, version, gasHex, owner] = await Promise.all([ex.getAllOpPrices(), ex.getACLAddress(), ex.getVersion(), p.send('eth_gasPrice', []), ex.owner()]);
console.log('mainnet executor:', version, '| ACL matches docs:', acl === ACL, '| owner is a contract:', (await p.getCode(owner)).length > 2);
const price = Object.fromEntries(prices.map((x) => [Number(x.op), x.price]));
const f = ethers.formatEther;
console.log('FHE prices in BNB: add', f(price[1]), 'mul', f(price[3]), 'div', f(price[4]), 'verify input', f(price[17]));
const gas = BigInt(gasHex);
console.log('gas price', ethers.formatUnits(gas, 'gwei'), 'gwei');
let sum = 0n;
for (const [name, g] of [['deploy a small test contract', 2000000n], ['store the encrypted amount', 400000n], ['one adjustment', 500000n]]) { sum += g * gas; console.log(`${name}: ${g} gas (assumed) = ${f(g * gas)} BNB`); }
const fee = price[1] + price[3] + price[4];
console.log('FHE fee for mul + div + add:', f(fee), 'BNB');
let usd = null;
try { usd = Number((await (await fetch('https://api.binance.com/api/v3/ticker/price?symbol=BNBUSDT', { signal: AbortSignal.timeout(8000) })).json()).price); } catch { /* price is optional */ }
console.log('TOTAL', f(sum + fee), 'BNB', usd ? `= about $${(Number(f(sum + fee)) * usd).toFixed(2)} at $${usd.toFixed(2)} per BNB` : '(USD price not available)');
process.exit(0);
