// Opens encrypted amounts on this device. The amounts and the key that opens them live only in memory:
// they are never stored, logged or sent anywhere.
//
// Primus's own SDK would send the request through its server, whose wallet had no test BNB on 25 December 2026, and would
// store the key in the browser. So the reader's own wallet sends the request here, and only Primus's decryption engine is used.
import { ethers } from 'ethers';
import { CHAIN_ID, configAbi, decryptionAbi, OURS, PRIMUS } from './contracts';
import { Events, read, wait } from './node';
import { Problem, settled } from './problem';

/** Gas for one request, measured on 25 December 2026: 744,000 for 1 value, 983,000 for 6, 1,365,000 for 14. */
export const openingGas = (values: number) => BigInt(697_000 + 47_800 * values);

export type Step = 'ready' | 'sign' | 'send' | 'chain' | 'primus' | 'open';
type Engine = {
  default: () => Promise<unknown>;
  wasm_enc_keygen: () => [Uint8Array, Uint8Array];
  wasm_unsigncrypt: (share: Uint8Array, signer: Uint8Array, secret: Uint8Array, open: Uint8Array) => Uint8Array;
  wasm_combine_secret: (shares: Uint8Array[]) => Uint8Array;
};
let engine: Promise<Engine> | undefined;
const loadEngine = () => (engine ??= (async () => {
  const url = '/primus/kms_lib.js', m = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as Engine;
  await m.default(); return m;
})().catch(() => { engine = undefined; throw new Problem('failed', 'Could not load the part that opens amounts.', 'Nothing was sent. Check your connection and try again.', undefined); }));

/** One request for every amount this wallet may read. Running it again carries on where it stopped; it never sends twice. */
export class Opening {
  private keys?: [Uint8Array, Uint8Array]; private permit?: { start: number; signature: string };
  private tx?: string; private request?: { id: bigint; events: Events };
  constructor(private signer: ethers.Signer, private user: string, readonly handles: string[]) {}
  get sent() { return this.tx; }

  async run(onStep: (s: Step, tx?: string) => void): Promise<Map<string, bigint>> {
    const lib = await loadEngine(), pairs = this.handles.map((ctHandle) => ({ ctHandle, contractAddress: OURS.clause }));
    this.keys ??= lib.wasm_enc_keygen();
    const [secret, open] = this.keys, publicKey = ethers.hexlify(open), abi = new ethers.Interface(decryptionAbi);

    if (!this.permit) {
      onStep('ready'); // after a payment or a raise, Primus needs a few seconds to finish the new encrypted values
      const ready = () => read((p) => new ethers.Contract(PRIMUS.decryption, abi, p).isUserDecryptionReady(this.user, pairs, '0x00') as Promise<boolean>).catch(() => false);
      for (const end = Date.now() + 45_000; !(await ready()); await wait(1500)) if (Date.now() > end) throw new Problem('no-answer', "Primus hasn't finished these amounts yet.", 'Nothing was sent. It usually takes a few seconds after a change. Try again in a minute.');
      onStep('sign');
      // Primus refuses a start time in the future, and this device's clock may run ahead of the chain's.
      const start = (await read((p) => p.getBlock('latest')))!.timestamp - 60;
      const signature = await this.signer.signTypedData(
        { name: 'Decryption', version: '1', chainId: CHAIN_ID, verifyingContract: PRIMUS.decryption },
        { RequestUserDecryptSignData: [{ name: 'publicKey', type: 'bytes' }, { name: 'contractAddresses', type: 'address[]' }, { name: 'startTimestamp', type: 'uint256' }, { name: 'durationDays', type: 'uint256' }, { name: 'extraData', type: 'bytes' }] },
        { publicKey, contractAddresses: [OURS.clause], startTimestamp: start, durationDays: 1, extraData: '0x00' });
      this.permit = { start, signature };
    }
    if (!this.tx) {
      onStep('send');
      const args = [pairs, [this.permit.start, 1], [CHAIN_ID, [OURS.clause]], this.user, publicKey, this.permit.signature, '0x00'], data = abi.encodeFunctionData('requestUserDecryption', args);
      // A free rehearsal first, so that a refusal costs nothing.
      await read((p) => new ethers.Contract(PRIMUS.decryption, abi, p).requestUserDecryption.staticCall(...args, { from: this.user }));
      this.tx = await (this.signer as ethers.JsonRpcSigner).sendUncheckedTransaction({ to: PRIMUS.decryption, data });
    }
    if (!this.request) {
      onStep('chain', this.tx);
      const receipt = await settled(this.tx).catch((e: Problem) => { if (e.kind === 'failed') { this.tx = undefined; this.permit = undefined; } throw e; });
      const log = receipt.logs.filter((l) => l.address === PRIMUS.decryption).map((l) => abi.parseLog(l)).find((l) => l?.name === 'UserDecryptionRequest');
      if (!log) throw new Problem('failed', 'Primus did not register the request.', 'The transaction went through, but it holds no request.', this.tx);
      this.request = { id: log.args.requestID, events: new Events(PRIMUS.decryption, abi.encodeFilterTopics('UserDecryptionResponse', [log.args.requestID]), receipt.blockNumber) };
    }

    onStep('primus', this.tx);
    const { events } = this.request;
    const [signers, needed] = await read((p) => { const c = new ethers.Contract(PRIMUS.config, configAbi, p); return Promise.all([c.getKmsSigners() as Promise<string[]>, c.getUserDecryptionThreshold() as Promise<bigint>]); });
    const answers = new Map<string, string>(); // one answer per key holder
    for (const end = Date.now() + 60_000; answers.size < Number(needed); await wait(1200)) {
      if (Date.now() > end) throw new Problem('no-answer', 'Primus has not answered yet.', 'Your request is on the chain. You can keep waiting for the same request without paying again.', this.tx);
      const logs = await events.look().catch(() => []);
      for (const l of logs) {
        const a = abi.parseLog(l)!.args;
        const who = ethers.verifyTypedData({ name: 'Decryption', version: '1', chainId: CHAIN_ID, verifyingContract: PRIMUS.decryption },
          { ResponseUserDecryptSignData: [{ name: 'publicKey', type: 'bytes' }, { name: 'ctHandles', type: 'bytes32[]' }, { name: 'userDecryptedData', type: 'bytes' }, { name: 'extraData', type: 'bytes' }] },
          { publicKey, ctHandles: this.handles, userDecryptedData: a.userDecryptedData, extraData: a.extraData }, a.signature);
        if (signers.includes(who)) answers.set(who, a.userDecryptedData); // anyone else's answer is ignored
      }
    }

    onStep('open', this.tx);
    const shareKey = ethers.getBytes(PRIMUS.shareKey);
    const plain = lib.wasm_combine_secret([...answers.values()].map((s) => lib.wasm_unsigncrypt(ethers.getBytes(s), shareKey, secret, open)));
    if (plain.length !== 32 * this.handles.length) throw new Problem('failed', 'Could not open the answer.', 'Primus answered, but the answer does not have the expected form.', this.tx);
    return new Map(this.handles.map((h, i) => [h, ethers.toBigInt(plain.slice(32 * i, 32 * i + 32))]));
  }
}
