import { ethers } from 'ethers';
import { CHAIN_ID, NODES } from './contracts';

const providers = new Map<string, ethers.JsonRpcProvider>();
const provider = (url: string) => {
  if (!providers.has(url)) {
    const request = new ethers.FetchRequest(url); request.timeout = 8000;
    providers.set(url, new ethers.JsonRpcProvider(request, CHAIN_ID, { staticNetwork: true }));
  }
  return providers.get(url)!;
};

/** Runs a read on the first public node that answers. A refusal by a contract is an answer, so it is passed on. */
export async function read<T>(fn: (p: ethers.JsonRpcProvider) => Promise<T>): Promise<T> {
  let last: unknown;
  for (const url of NODES) {
    try { return await fn(provider(url)); } catch (e) { if ((e as { code?: string }).code === 'CALL_EXCEPTION') throw e; last = e; }
  }
  throw last;
}
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Looks for a receipt until time runs out, moving on to another node whenever one fails. `null` means "not known yet". */
export async function receiptOf(tx: string, ms = 60_000) {
  for (const end = Date.now() + ms; ; await wait(1200)) {
    const r = await read((p) => p.getTransactionReceipt(tx)).catch(() => null);
    if (r || Date.now() > end) return r;
  }
}

/** Finds events after a block. Only the first public node searches events for free (checked 25 December 2026). If it does not
 *  answer, the spare nodes hand over whole blocks instead, which are small on this network, and we look through them. */
export class Events {
  private next: number; private seen: ethers.Log[] = [];
  constructor(private address: string, private topics: (string | string[] | null)[], private from: number) { this.next = from; }
  async look(): Promise<ethers.Log[]> {
    try { return await provider(NODES[0]).getLogs({ address: this.address, topics: this.topics, fromBlock: this.from, toBlock: 'latest' }); } catch { /* use the spare nodes */ }
    return read(async (p) => {
      const last = Math.min(await p.getBlockNumber(), this.next + 39), numbers = Array.from({ length: Math.max(0, last - this.next + 1) }, (_, i) => this.next + i);
      const blocks = (await Promise.all(numbers.map((n) => p.send('eth_getBlockReceipts', [ethers.toQuantity(n)])))) as ({ logs: ethers.Log[] }[] | null)[];
      if (blocks.some((b) => !b)) throw new Error('this node is behind');
      const match = (l: ethers.Log) => l.address.toLowerCase() === this.address.toLowerCase() && this.topics.every((t, i) => !t || [t].flat().includes(l.topics[i]));
      this.seen.push(...blocks.flatMap((b) => b!.flatMap((r) => r.logs.filter(match)))); this.next = last + 1;
      return this.seen;
    });
  }
}
