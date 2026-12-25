// Encrypt and decrypt with Primus FHE without Primus's relayer.
//
// Primus's SDK sends two requests to a Primus server, which turns each into a public transaction and pays the gas.
// On BNB Testnet that server's wallet is empty. Both contract functions are open to anyone, so here the user's own
// wallet sends those two transactions. Primus's machines still do the real work, and every signature they return is
// checked with the SDK's own code. If they do not answer, this fails with an error. It never falls back to a mock.
import { ethers } from 'ethers';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FheTransformSDK, FheType } from '@primuslabs/fhetransform-sdk';

const dist = path.dirname(fileURLToPath(import.meta.resolve('@primuslabs/fhetransform-sdk')));
const inside = (p) => import(pathToFileURL(path.join(dist, p)));
const [{ encryptWithZk, getMetadata }, { getOrFetchPublickey }, { verifyHandlesAlphatrionSignatures, encodeProofData }, { signDecryptionPermit }, { getOrCreateKeyPair }, { verifyUserDecryptionSignatures, decryptKmsSignedcryptedShares }, { ciphertextVerificationAbi }, { decryptionAbi }, { spaceBridgeConfigAbi }, { setLogLevel }] = await Promise.all(
  ['jazz/encrypt-p.js', 'jazz/encrypt-key-p.js', 'jazz/input-proof-p.js', 'jazz/permit.js', 'jazz/key-pair.js', 'jazz/user-decrypt-p.js', 'abis/ciphertext_verification.abi.js', 'abis/decryption.abi.js', 'abis/space_bridge_config.abi.js', 'core/logger.js'].map(inside));
setLogLevel('ERROR'); // at its normal level the SDK prints decrypted amounts

const bare = (h) => h.replace(/^0x/, '');
export class NoAnswer extends Error {}
export class NotReady extends Error {}

/** Poll the chain for an event. Public testnet nodes drop subscriptions, so asking again is more reliable. */
async function waitFor(contract, filter, fromBlock, enough, timeoutMs, what) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const logs = await contract.queryFilter(filter, fromBlock, 'latest').catch(() => []);
    if (logs.length >= enough) return logs;
    if (Date.now() > end) throw new NoAnswer(`${what}: ${logs.length} of ${enough} answers after ${timeoutMs / 1000} s`);
    await new Promise((r) => setTimeout(r, 1500));
  }
}

export function connect(signer) {
  const sdk = new FheTransformSDK({ provider: signer.provider, signer });
  return { sdk, client: sdk.jazz, signer };
}

/** Sends a request once. `pending` keeps its hash from before the wait, so a restart waits for the same request again. */
async function askOnce(contract, eventName, pending, send, onStep) {
  let tx = pending.tx;
  if (tx) onStep('waiting for an earlier request', { tx });
  else { tx = (await send()).hash; pending.tx = tx; pending.save?.(); }
  const receipt = await contract.runner.provider.waitForTransaction(tx, 1, 120_000);
  if (!receipt) throw new Error('no answer from the chain yet for ' + tx + '. Run again to check it');
  if (receipt.status !== 1) { delete pending.tx; pending.save?.(); throw new Error('the chain refused the request ' + tx); }
  const log = receipt.logs.map((l) => { try { return contract.interface.parseLog(l); } catch { return null; } }).find((l) => l?.name === eventName);
  return { log, receipt };
}

/** Encrypts on this computer, then asks Primus's machines to vouch for it. Returns what a contract accepts. */
export async function encryptDirect({ sdk, client, signer }, { value, contractAddress, timeoutMs = 60_000, onStep = () => {}, pending = {} }) {
  const info = await sdk.getChainInfo(), userAddress = await signer.getAddress(), chainId = await sdk.getChainID();
  if (sdk.isMock()) throw new Error('refusing mock mode');
  const cv = new ethers.Contract(info.ciphertextVerificationAddress, ciphertextVerificationAbi, signer);
  const { log: request, receipt } = await askOnce(cv, 'VerifyProofRequest', pending, async () => {
    const pks = await getOrFetchPublickey(client, { isMock: false });
    const metadata = getMetadata({ chainId, aclAddress: info.aclContractAddress, contractAddress, userAddress });
    const sealed = await encryptWithZk({ payloads: [{ value, fheType: FheType.ve_uint64 }], pks, metadata });
    onStep('encrypted on this computer');
    return cv.requestVerifyProof(chainId, contractAddress, userAddress, typeof sealed === 'string' ? sealed : ethers.hexlify(sealed), '0x00');
  }, onStep);
  const id = request.args.zkProofId;
  onStep('request sent', { tx: receipt.hash, id: String(id), gasUsed: String(receipt.gasUsed) });

  const [answer] = await waitFor(cv, cv.filters.VerifyProofResponseConsensus(id), receipt.blockNumber, 1, timeoutMs, 'encryption check');
  const result = { handles: [...answer.args.ctHandles], alphatrionEip712Signatures: [...answer.args.signatures], extraData: '0x00' };
  await verifyHandlesAlphatrionSignatures(client, { chainId, verifyingContract: info.ciphertextVerificationAddress, userAddress, contractAddress }, result);
  onStep('vouched for', { tx: answer.transactionHash });
  return { handle: result.handles[0], data: ethers.hexlify(encodeProofData(result.handles, result.alphatrionEip712Signatures, ethers.getBytes('0x00'))) };
}

/** Asks Primus's key holders for one value. Only this signer can open the answer. */
export async function decryptDirect({ sdk, client, signer }, { handle, contractAddress, timeoutMs = 60_000, onStep = () => {}, pending = {} }) {
  const info = await sdk.getChainInfo(), userAddress = await signer.getAddress(), chainId = await sdk.getChainID();
  if (sdk.isMock()) throw new Error('refusing mock mode');
  // Primus refuses a permit that starts in the future, and this computer's clock may run ahead of the chain's.
  const startTimestamp = (await signer.provider.getBlock('latest')).timestamp - 60;
  const keypair = await getOrCreateKeyPair(sdk, userAddress);
  const permit = await signDecryptionPermit(sdk, { contractAddresses: [contractAddress], startTimestamp, durationDays: 1, signerAddress: userAddress, transportKeyPair: keypair, signer });
  const m = permit.eip712.message;
  const d = new ethers.Contract(info.decryptionContractAddress, decryptionAbi, signer);
  const threshold = await new ethers.Contract(info.spaceBridgeConfigAddress, spaceBridgeConfigAbi, signer).getUserDecryptionThreshold();

  // Primus's compute nodes must finish the sum and post it before anyone can ask to read it.
  const pairs = [{ ctHandle: handle, contractAddress }], end = Date.now() + timeoutMs;
  while (!pending.tx && !(await d.isUserDecryptionReady(userAddress, pairs, '0x00').catch(() => false))) {
    if (Date.now() > end) throw new NotReady(`Primus's compute nodes have not finished this value after ${timeoutMs / 1000} s, or this wallet may not read it`);
    await new Promise((r) => setTimeout(r, 1500));
  }
  if (!pending.tx) onStep('ready to read');

  const { log: request, receipt } = await askOnce(d, 'UserDecryptionRequest', pending, () => d.requestUserDecryption(pairs, { startTimestamp: m.startTimestamp, durationDays: m.durationDays }, { chainId, addresses: [...m.contractAddresses] }, userAddress, keypair.publicKey, permit.signature, m.extraData), onStep);
  const id = request.args.requestID;
  onStep('request sent', { tx: receipt.hash, id: String(id), gasUsed: String(receipt.gasUsed) });

  const answers = await waitFor(d, d.filters.UserDecryptionResponse(id), receipt.blockNumber, Number(threshold), timeoutMs, 'decryption');
  const shares = answers.map((a) => ({ payload: bare(a.args.userDecryptedData), signature: bare(a.args.signature), extraData: bare(a.args.extraData) }));
  await verifyUserDecryptionSignatures(client, { chainId, verifyingContract: info.decryptionContractAddress, handles: [handle], publicKey: keypair.publicKey }, shares);
  const [plain] = await decryptKmsSignedcryptedShares([handle], shares, keypair, info.kmsDecryptionSignerAddress);
  onStep('opened on this computer');
  return plain.value;
}

/** Would Primus's real contract take a request from someone without access? A free, read-only call. Returns the refusal. */
export async function refusalFor({ sdk, signer }, { handle, contractAddress }) {
  const info = await sdk.getChainInfo(), userAddress = await signer.getAddress(), chainId = await sdk.getChainID();
  const startTimestamp = (await signer.provider.getBlock('latest')).timestamp - 60, keypair = await getOrCreateKeyPair(sdk, userAddress);
  const permit = await signDecryptionPermit(sdk, { contractAddresses: [contractAddress], startTimestamp, durationDays: 1, signerAddress: userAddress, transportKeyPair: keypair, signer }), m = permit.eip712.message;
  const d = new ethers.Contract(info.decryptionContractAddress, decryptionAbi, signer);
  return d.requestUserDecryption.staticCall([{ ctHandle: handle, contractAddress }], { startTimestamp: m.startTimestamp, durationDays: m.durationDays }, { chainId, addresses: [contractAddress] }, userAddress, keypair.publicKey, permit.signature, m.extraData).then(() => 'ALLOWED', (e) => e.revert?.name ?? String(e.data ?? e.shortMessage));
}
