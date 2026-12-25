'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Change, Month } from '../lib/agreement';
import { day, index, limits, month, percent } from '../lib/sum';
import { Blank, Cross, Line, Tick, useLocale } from './ui';

export const RULES = ['Use the month before', "Use the average of the months on either side, as BLS suggests", 'Wait until both agree on a number'];

/** One private value. The caller decides what is shown: the amount, a button, or the words "Amount hidden". */
export type Private = (handle: string | undefined, what: string, line: string) => { value: ReactNode; note?: ReactNode; below?: ReactNode };

export function Worksheet({ id, change, title, at = 0, amount, unit }: { id: number; change: Change; title: string; at?: number; amount: { start: ReturnType<Private>; next: ReturnType<Private> }; unit: string }) {
  const locale = useLocale(), { done, now, start } = change;
  const proof = (m: Month) => <><span className="mark"><Tick />Proven</span><span>{day(m.seenAt, locale)}. <Link href={`/check/${id}#proof-${m.month}`}>See the proof<span className="sr"> for {month(m.month, locale)}</span></Link></span></>;
  const official = 'all items, US city average';

  /** The words for one official number. `source` is how the finished change got it; without one we show what the registry knows. */
  const line = (n: number, label: string, m: Month, used?: number, source?: number) => {
    const sub = `${month(m.month, locale)}, ${official}`;
    if (used !== undefined && source !== undefined) {
      const how = m.status === 3 ? <><span className="mark bad"><Cross />Two proofs disagree</span><span><Link href={`/check/${id}#proof-${m.month}`}>See the proof</Link></span></>
        : source === 0 ? proof(m)
        : source === 3 ? <><span className="mark plain"><Blank />Agreed by both, not proven</span><span>Both parties typed the same number.</span></>
        : <><span className="mark plain"><Blank />Not published by BLS</span><span>{source === 1 ? 'The month before is used, as both agreed.' : 'The average of the months on either side is used, as both agreed.'} <Link href={`/check/${id}#proof-${m.month}`}>See the proof</Link></span></>;
      const warn = m.status === 3 ? <div className="box bad"><b>Two valid proofs now disagree about this month.</b><p>This change was worked out before that and stays as it is.</p></div> : undefined;
      return <Line n={n} label={label} sub={sub} note={how} below={warn} kind="short">{index(used)}</Line>;
    }
    if (m.status === 1) return <Line n={n} label={label} sub={sub} note={proof(m)} kind="short">{index(m.value)}</Line>;
    if (m.status === 2) return <Line n={n} label={label} sub={sub} note="Proven: BLS lists this month without a number."><span className="mark plain"><Blank />Not published by BLS</span></Line>;
    if (m.status === 3) return <Line n={n} label={label} sub={sub} note="This change is paused until both parties agree on a number."><span className="mark bad"><Cross />Two proofs disagree</span></Line>;
    return <Line n={n} label={label} sub={sub} note="Nobody has recorded a proof for this month yet."><span className="mark plain"><Blank />No proof yet</span></Line>;
  };

  const waiting = <span className="word">{now.status === 0 ? 'Waiting for line 2' : 'Not worked out yet'}</span>;
  const limited = done && done.divisor === 1_000_000 && done.indexBase !== 1_000_000;
  return <section className="part" aria-label={title}>
    <h2 className="bar">{title} <span>{done || change.dueAt <= at ? 'Due' : 'Not due until'} {day(change.dueAt, locale)}</span></h2>
    <Line n={1} label="Starting amount" sub="Agreed when both parties signed" note={amount.start.note} below={amount.start.below}>{amount.start.value}</Line>
    {line(2, 'Consumer price index now', now, done?.indexNow, done?.source)}
    {line(3, 'Consumer price index at the start', start, done?.indexBase, done?.baseSource)}
    <Line n={4} label="Change" sub={limited ? 'Line 2 divided by line 3, held at the agreed limit' : 'Line 2 divided by line 3'} kind={done ? 'short' : ''} note={`${limited ? 'Limit reached' : 'Agreed limits'}: ${limits(change.floorPpm, change.capPpm, locale)}.`}>{done ? percent(done.multiplier, done.divisor, locale) : waiting}</Line>
    <Line n={5} label="New amount" sub={done ? `Line 1 raised by line 4, rounded to the nearest ${unit}` : 'Line 1 raised by line 4'} kind="total" note={done ? amount.next.note : undefined} below={done ? amount.next.below : undefined}>{done ? amount.next.value : waiting}</Line>
  </section>;
}
export const hidden: ReturnType<Private> = { value: <span className="hid">Amount hidden</span>, note: 'Private. Only people the two parties allow can read it.' };
export const hiddenResult: ReturnType<Private> = { value: <span className="hid">Amount hidden</span>, note: 'Calculated while encrypted, and still encrypted.' };
