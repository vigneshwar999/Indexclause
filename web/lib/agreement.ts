import { ethers } from 'ethers';
import { accessAbi, clauseAbi, OURS, PRIMUS, registryAbi } from './contracts';
import { read, wait } from './node';

export const EMPTY = ethers.ZeroHash;
/** What the registry knows about a month: 0 nothing, 1 published, 2 not published, 3 disputed. */
export type Month = { month: number; status: number; value: number; otherValue: number; seenAt: number; attestor: string; proof: string };
export type Change = {
  step: number; dueAt: number; floorPpm: number; capPpm: number; now: Month; start: Month;
  /** Filled in once the change has been worked out. Source: 0 proven, 1 month before, 2 mean of neighbours, 3 agreed by both. */
  done?: { handle: string; indexNow: number; indexBase: number; source: number; baseSource: number; multiplier: number; divisor: number; madeAt: number };
};
export type Payment = { handle: string; covered: string; paidAt: number; period: number; step: number };
export type Agreement = {
  id: number; state: number; payer: string; payee: string; token: string; currency: string; decimals: number; signedAt: number; endedAt: number; endsAt: number;
  rule: number; currentStep: number; startHandle: string; changes: Change[]; payments: Payment[]; shared: { step: number; by: string; reader: string }[]; readAt: number;
};

/** Reads everything as it was in one block. `since` is a block that must be included: public nodes can be a moment behind. */
export async function loadAgreement(id: number, since = 0): Promise<Agreement | null> {
  for (let tries = 0; ; tries++) {
    try { return await snapshot(id, since); } catch (e) { if (!since || tries >= 8 || (e as { code?: string }).code === 'CALL_EXCEPTION') throw e; await wait(1000); }
  }
}
const snapshot = (id: number, since: number): Promise<Agreement | null> => read(async (p) => {
    const clause = new ethers.Contract(OURS.clause, clauseAbi, p), registry = new ethers.Contract(OURS.registry, registryAbi, p);
    const head = (await p.getBlock('latest'))!; if (head.number < since) throw new Error('this node is behind');
    const at = { blockTag: Math.max(since, head.number - 2) }, block = head;
    const [a, paid, series] = await Promise.all([clause.agreement(id, at), clause.payments(id, at), registry.SERIES_ID()]);
    if (Number(a.state) === 0) return null;
    const t = a.terms;
    const monthOf = async (m: number): Promise<Month> => { const { status, e } = await registry.entry(series, m, at); return { month: m, status: Number(status), value: Number(e.value), otherValue: Number(e.otherValue), seenAt: Number(e.valueFirstSeen) || Number(e.missingLastSeen), attestor: e.attestor, proof: e.proof }; };
    const start = await monthOf(Number(t.baseMonth));
    const changes = await Promise.all([...t.steps].map(async (s: ethers.Result, i: number): Promise<Change> => {
      const [now, d] = await Promise.all([monthOf(Number(s.indexMonth)), clause.adjustment(id, i + 1, at)]);
      return { step: i + 1, dueAt: Number(s.dueAt), floorPpm: Number(s.floorPpm), capPpm: Number(s.capPpm), now, start,
        done: Number(d.madeAt) ? { handle: d.amount, indexNow: Number(d.indexNow), indexBase: Number(d.indexBase), source: Number(d.source), baseSource: Number(d.baseSource), multiplier: Number(d.multiplier), divisor: Number(d.divisor), madeAt: Number(d.madeAt) } : undefined };
    }));
    const steps = [0, ...changes.filter((c) => c.done).map((c) => c.step)];
    const shared = (await Promise.all(steps.flatMap((step) => [t.payer, t.payee].map(async (by: string) => ({ step, by, reader: (await clause.readerOf(id, step, by, at)) as string }))))).filter((x) => x.reader !== ethers.ZeroAddress);
    return {
      id, state: Number(a.state), payer: t.payer, payee: t.payee, token: t.token, currency: ethers.toUtf8String(t.currency), decimals: Number(t.decimals), signedAt: Number(a.signedAt), endedAt: Number(a.endedAt), endsAt: Number(t.endsAt),
      rule: Number(t.missingMonthRule), currentStep: Number(a.currentStep), startHandle: a.baseAmount, changes, shared, readAt: block.timestamp,
      payments: [...paid].map((x: ethers.Result) => ({ handle: x.amount, covered: x.covered, paidAt: Number(x.paidAt), period: Number(x.period), step: Number(x.step) })),
    };
  });

/** Which of these encrypted values may this wallet read? Primus's own public list decides. */
export async function readable(handles: string[], user: string) {
  return read(async (p) => { const acl = new ethers.Contract(PRIMUS.access, accessAbi, p); const ok = await Promise.all(handles.map((h) => acl.isAllowed(h, user) as Promise<boolean>)); return handles.filter((_, i) => ok[i]); });
}
export const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
