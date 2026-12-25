import { receiptOf } from './node';

/** What went wrong, in words a person can act on. `kind` decides which button is offered. */
export type Kind = 'rejected' | 'no-gas' | 'no-answer' | 'unknown' | 'refused' | 'failed';
export class Problem extends Error {
  constructor(readonly kind: Kind, readonly title: string, message: string, readonly tx?: string) { super(message); }
}

type Wire = { code?: number | string; message?: string; shortMessage?: string; revert?: { name?: string }; info?: { error?: Wire }; error?: Wire; reason?: string };
export function explain(e: unknown): Problem {
  if (e instanceof Problem) return e;
  const w = e as Wire, inner = w.info?.error ?? w.error, text = `${w.message ?? ''} ${inner?.message ?? ''}`.toLowerCase();
  if (w.code === 'ACTION_REJECTED' || w.code === 4001 || inner?.code === 4001) return new Problem('rejected', 'You cancelled in your wallet.', 'Nothing was sent.');
  if (w.code === 'INSUFFICIENT_FUNDS' || text.includes('insufficient funds')) return new Problem('no-gas', 'This wallet has too little test BNB.', 'Nothing was sent. Add a little test BNB and try again.');
  if (w.revert?.name === 'ACLNotAllowed') return new Problem('refused', 'This wallet may not read this amount.', 'Primus refused the request, so nothing was sent.');
  if (w.revert?.name) return new Problem('refused', 'The contract refused this.', `Nothing was changed. Its reason: ${w.revert.name}.`);
  if (w.code === 'CALL_EXCEPTION') return new Problem('refused', 'The contract refused this.', 'Nothing was changed, and it gave no reason we can read.');
  return new Problem('failed', 'Something went wrong.', w.shortMessage ? `We only know this: ${w.shortMessage}.` : 'We do not know why.');
}

/** Waits for a transaction. Never guesses: no answer in time is "unknown", not "failed". */
export async function settled(tx: string) {
  const receipt = await receiptOf(tx);
  if (!receipt) throw new Problem('unknown', "We don't know yet if this went through.", 'It was sent, but BNB Testnet has not confirmed it. Check again before trying a second time.', tx);
  if (receipt.status !== 1) throw new Problem('failed', 'BNB Testnet refused the transaction.', 'Nothing was changed. The network fee was still used.', tx);
  return receipt;
}
