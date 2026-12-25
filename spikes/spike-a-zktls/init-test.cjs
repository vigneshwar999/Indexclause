// Does the zkTLS SDK start on this computer? Read-only provider: no key, no fee, no transaction.
const { ethers } = require('ethers');
const { PrimusNetwork } = require('@primuslabs/network-core-sdk');
(async () => {
  const t = Date.now();
  const p = new ethers.providers.JsonRpcProvider('https://data-seed-prebsc-1-s1.bnbchain.org:8545', 97);
  try { console.log('init on chain 97:', await new PrimusNetwork().init(p, 97), ((Date.now() - t) / 1000).toFixed(1) + 's'); } catch (e) { console.log('init FAILED:', (e && e.message) || e); }
  process.exit(0);
})();
