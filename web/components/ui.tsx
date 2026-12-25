'use client';
import { Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { moneyParts } from '../lib/sum';
import { EXPLORER } from '../lib/contracts';
import { short } from '../lib/agreement';

const Sign = ({ d }: { d?: string }) => <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="1" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" />{d && <path d={d} fill="none" stroke="currentColor" strokeWidth="2.4" />}</svg>;
export const Tick = () => <Sign d="M5 10.4l3.4 3.4L15.2 6" />;
export const Cross = () => <Sign d="M5.5 5.5l9 9m0-9l-9 9" />;
export const Blank = () => <Sign />;

const none = () => () => {};
/** The visitor's own number style. The server does not know it, so the first paint uses US English. */
export const useLocale = () => useSyncExternalStore(none, () => navigator.language || 'en-US', () => 'en-US');
/** False on the server and during the first paint, true after. */
export const useReady = () => useSyncExternalStore(none, () => true, () => false);

/** An amount that may wrap only after a separator, so a number is never cut in the middle. */
export function Money({ units, currency, decimals }: { units: bigint; currency: string; decimals: number }) {
  return <span>{moneyParts(units, currency, decimals, useLocale()).map((p, i) => <Fragment key={i}>{i > 0 && <wbr />}{p}</Fragment>)}</span>;
}
export const Tx = ({ hash, children }: { hash: string; children: ReactNode }) => <a href={`${EXPLORER}/tx/${hash}`} target="_blank" rel="noreferrer">{children}<span className="sr"> (opens BscScan in a new tab)</span></a>;
export const Address = ({ a }: { a: string }) => <a href={`${EXPLORER}/address/${a}`} target="_blank" rel="noreferrer" title={a}><code>{short(a)}</code><span className="sr"> (opens BscScan in a new tab)</span></a>;

export function Line({ n, label, sub, children, note, below, kind = '' }: { n: ReactNode; label: string; sub?: ReactNode; children: ReactNode; note?: ReactNode; below?: ReactNode; kind?: string }) {
  return <div className={`line ${kind}`} role="group" aria-label={label}><div className="n">{n}</div><div className="l"><b>{label}</b>{sub && <small>{sub}</small>}</div><div className="v">{children}</div><div className="note">{note}</div>{below && <div className="below">{below}</div>}</div>;
}
export function Copies({ pub, onChange }: { pub: boolean; onChange: (pub: boolean) => void }) {
  return <div className={`copies ${pub ? 'public' : ''}`} role="group" aria-label="Choose a copy">
    <button type="button" aria-pressed={!pub} onClick={() => onChange(false)}><i />What you see</button>
    <button type="button" aria-pressed={pub} onClick={() => onChange(true)}><i />What everyone else sees</button>
  </div>;
}
