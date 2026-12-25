// Read-only checks against BNB Testnet (97). Sends no transactions and holds no key.
import { ethers } from 'ethers';
const p = new ethers.JsonRpcProvider('https://bsc-testnet-rpc.publicnode.com', 97, { staticNetwork: true });
const bal = async (a) => Number(ethers.formatEther(await p.getBalance(a))).toFixed(5);
const TASK = '0x05e55E36C33324C81e163125d36Ac26f585ACa8e', NODE = '0xE8AeA2A1d891bA268c16b657B9A53EF187425c21';
const ACL = '0x73d8e6Aa72DFD64ADcdF388411A6EE3F3CFa98B5', SB = '0xaF2e46a68AfBdf75026643f0ecFa4f355A3F22Ca';
const DEC = '0x979A0Ccee4546dCDd0234db28cFf1A06DE2eb4d7', CV = '0x26123D7a7406c3a1D54C15C8A129f2bdB55C4dec';
const EXEC = '0xfA1f2CF8B46BA9D0FCa7b6AD484dc69E4A0E1ceb';
const out = {};
const t = async (n, f) => { try { out[n] = String(await f()); } catch (e) { out[n] = 'ERR ' + (e.shortMessage || e.message).slice(0, 180); } };
const c = (a, abi) => new ethers.Contract(a, abi, p);
const task = c(TASK, ['function queryLatestFeeInfo(uint8) view returns (tuple(uint256 primusFee,uint256 attestorFee,uint64 settedAt))', 'function taskCount() view returns(uint256)', 'function taskTimeout() view returns(uint64)', 'function callbackGasLimit() view returns(uint256)', 'function owner() view returns(address)']);
const sb = c(SB, ['function getAlphatrionTxSenders() view returns(address[])', 'function getKmsTxSenders() view returns(address[])', 'function getAlphatrionThreshold() view returns(uint256)', 'function getPublicDecryptionThreshold() view returns(uint256)', 'function getUserDecryptionThreshold() view returns(uint256)', 'function getVersion() pure returns(string)']);
const ex = c(EXEC, ['function getVersion() pure returns(string)', 'function getACLAddress() view returns(address)', 'function getDecryptionAddress() view returns(address)', 'function getSpaceBridgeConfigAddress() view returns(address)', 'function getCiphertextVerificationAddress() view returns(address)', 'function getHandleVersion() pure returns(uint8)', 'function owner() view returns(address)']);
const senders = async (l) => (await Promise.all(l.map(async (a) => `${a} bal=${await bal(a)} nonce=${await p.getTransactionCount(a)}`))).join(' ; ');
await Promise.all([
  t('zktls.taskFee', async () => { const f = await task.queryLatestFeeInfo(0); return `${ethers.formatEther(f[0] + f[1])} tBNB, set ${new Date(Number(f[2]) * 1000).toISOString()}`; }),
  t('zktls.taskCount', () => task.taskCount()), t('zktls.taskTimeout', () => task.taskTimeout()), t('zktls.callbackGasLimit', () => task.callbackGasLimit()), t('zktls.owner', () => task.owner()),
  ...Object.entries({ TASK, NODE, ACL, SB, DEC, CV, EXEC }).map(([n, a]) => t('code.' + n, async () => ((await p.getCode(a)).length - 2) / 2 + ' bytes')),
  t('exec.version', () => ex.getVersion()), t('exec.acl', () => ex.getACLAddress()), t('exec.decryption', () => ex.getDecryptionAddress()), t('exec.spaceBridge', () => ex.getSpaceBridgeConfigAddress()), t('exec.ciphertextVerification', () => ex.getCiphertextVerificationAddress()), t('exec.owner', () => ex.owner()),
  t('acl.version', () => c(ACL, ['function getVersion() pure returns(string)']).getVersion()), t('sb.version', () => sb.getVersion()),
  t('sb.thresholds(alphatrion/public/user)', async () => [await sb.getAlphatrionThreshold(), await sb.getPublicDecryptionThreshold(), await sb.getUserDecryptionThreshold()].join('/')),
  t('alphatrion.senders', async () => senders(await sb.getAlphatrionTxSenders())),
  t('kms.senders', async () => senders(await sb.getKmsTxSenders())),
]);
console.log(JSON.stringify(out, null, 1));
process.exit(0);
