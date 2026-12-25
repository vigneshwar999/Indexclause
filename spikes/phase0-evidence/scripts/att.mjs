import { ethers } from 'ethers';
const NI = '(uint64 version,uint8 status,address owner,address attestor,address recipient,string metaUrl,string[] urls,uint256 createTimestamp,uint256 bitmap,uint256 lastFailureTimestamp,uint256 failureCounter,uint256 successCounter)';
const nodeAbi = ['function selectNodes(bytes32,uint256) view returns(address[])', `function getNodeInfo(address) view returns(${NI})`], taskAbi = ['function taskCount() view returns(uint256)', 'function queryLatestFeeInfo(uint8) view returns((uint256,uint256,uint64))'];
const C = [
 ['BNB Testnet 97', 97, 'https://data-seed-prebsc-1-s1.bnbchain.org:8545', '0xE8AeA2A1d891bA268c16b657B9A53EF187425c21', '0x05e55E36C33324C81e163125d36Ac26f585ACa8e', null],
 ['Base Sepolia 84532', 84532, 'https://sepolia.base.org', '0xF7dc28456B19b2f8ca80B363c911CaDE1FB84bC6', '0xC02234058caEaA9416506eABf6Ef3122fCA939E8', 43200],
 ['BNB mainnet 56', 56, 'https://bsc-rpc.publicnode.com', '0xC3B952a0Cca681DB01334E01669b7823beBC6839', '0x7be04E0a97BD34aBBf510D963d55B6B89C37673d', null],
 ['Base mainnet 8453', 8453, 'https://mainnet.base.org', '0x9C1bb8197720d08dA6B9dab5704a406a24C97642', '0x151cb5eD5D10A42B607bB172B27BDF6F884b9707', 43200]];
await Promise.all(C.map(async ([name, id, u, n, t, day]) => { const out = [name]; try {
  const p = new ethers.JsonRpcProvider(u, id, { staticNetwork: true, batchMaxCount: 1 }); const N = new ethers.Contract(n, nodeAbi, p), T = new ethers.Contract(t, taskAbi, p);
  out.push('tasks ' + await T.taskCount()); try { const f = await T.queryLatestFeeInfo(0); out.push('fee ' + ethers.formatEther(f[0] + f[1])); } catch (e) { out.push('fee ERR'); }
  if (day) { try { const h = await p.getBlockNumber(); out.push('tasks 1d ago ' + await T.taskCount({ blockTag: h - day })); } catch (e) { out.push('1d ago n/a'); } }
  const seen = new Set(); for (let i = 0; i < 6; i++) for (const a of N.interface.decodeFunctionResult('selectNodes', await p.call({ from: t, to: n, data: N.interface.encodeFunctionData('selectNodes', [ethers.id('x' + i), 1]) }))[0]) seen.add(a);
  for (const a of seen) { const i = await N.getNodeInfo(a); const url = i.urls[0]; let ping; try { const r = await fetch((/^https?:/.test(url) ? url : 'https://' + url.replace(/^wss?:\/\//, '')), { signal: AbortSignal.timeout(9000) }); ping = r.status + ' ' + (await r.text()).slice(0, 40).replace(/\s+/g, ' '); } catch (e) { ping = 'NO ANSWER ' + (e.cause?.code || e.name); }
    out.push(`\n   attestor ${a} status=${i.status} ok=${i.successCounter} fail=${i.failureCounter} url=${url} -> ${ping}`); }
} catch (e) { out.push('ERR ' + (e.shortMessage || e.message).slice(0, 140)); } console.log(out.join(' | ')); }));
process.exit(0);
