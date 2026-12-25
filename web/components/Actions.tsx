'use client';
import { useCallback, useEffect, useId, useState } from 'react';
import { ethers } from 'ethers';
import type { Agreement } from '../lib/agreement';
import { same, short } from '../lib/agreement';
import { clauseAbi, OURS, tokenAbi } from '../lib/contracts';
import { useSend, type Sending } from '../lib/hooks';
import { read } from '../lib/node';
import { bnb, money, month } from '../lib/sum';
import type { Wallet } from '../lib/wallet';
import { Address, Tick, Tx, useLocale } from './ui';

export function Outcome({ s, checkAgain, done }: { s: Sending; checkAgain: () => void; done: string }) {
  return <div role="status">
    {s.state === 'wallet' && <div className="box"><b>Confirm it in your wallet.</b></div>}
    {s.state === 'chain' && <div className="box"><b>Waiting for BNB Testnet.</b><p>This usually takes about 6 seconds. {s.tx && <Tx hash={s.tx}>See the transaction</Tx>}</p></div>}
    {s.state === 'done' && <div className="box"><b><span className="mark"><Tick />{done}</span></b>{s.tx && <p><Tx hash={s.tx}>See the transaction</Tx></p>}</div>}
    {s.problem && <div className="box bad"><b>{s.problem.title}</b><p>{s.problem.message} {s.problem.tx && <Tx hash={s.problem.tx}>See the transaction</Tx>}</p>{s.problem.kind === 'unknown' && <button type="button" className="btn" onClick={checkAgain}>Check again</button>}</div>}
  </div>;
}

type Ready = { operator: boolean; funded: boolean; pay: bigint; mint: bigint };
const MINT = 500_000n;
export function Pay({ a, wallet, reload }: { a: Agreement; wallet: Wallet; reload: (since?: number) => Promise<void> }) {
  const locale = useLocale(), me = wallet.address!, [r, setR] = useState<Ready | 'failed'>(), [did, setDid] = useState(''), when = useId();
  const look = useCallback(async (since?: number) => {
    try {
      setR(await read(async (p) => {
        const at = since ? { blockTag: since } : {}, token = new ethers.Contract(a.token, tokenAbi, p), clause = new ethers.Contract(OURS.clause, clauseAbi, p);
        const [operator, balance, fee, mint] = await Promise.all([token.isOperator(me, OURS.clause, at), token.confidentialBalanceOf(me, at), token.quoteTransfer(), token.quoteMint()]);
        return { operator, funded: balance !== ethers.ZeroHash, mint, pay: await clause.quotePay(fee) };
      }));
    } catch { setR('failed'); }
  }, [a.token, me]);
  useEffect(() => { void look(); }, [look]);
  const tx = useSend(wallet.signer, async (block) => { await reload(block); await look(block); });
  const today = new Date(a.readAt * 1000), months = [-1, 0, 1, 2].map((k) => { const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + k, 1)); return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1; });
  const [period, setPeriod] = useState(months[2]);
  const go = (label: string, f: () => void) => { if (tx.busy) return; setDid(label); f(); };

  if (!r) return <p className="word" role="status">Checking your test dollars…</p>;
  if (r === 'failed') return <div className="box bad" role="alert"><b>Could not read your test dollars.</b><p>The public nodes did not answer. Nothing was sent.</p><button type="button" className="btn" onClick={() => { setR(undefined); void look(); }}>Try again</button></div>;
  return <form className="fields" onSubmit={(e) => { e.preventDefault(); go('Your payment is recorded. Show the amounts again to see if it was enough.', () => tx.send(OURS.clause, clauseAbi, 'pay', [a.id, period], me, r.pay)); }}>
    {!r.funded ? <div><h3>First, get test dollars</h3><p>They have no value. The amount you get here is public.</p><button type="button" className="btn" onClick={() => go('You have test dollars now.', () => tx.send(a.token, tokenAbi, 'mint', [MINT], me, r.mint))}>Get {money(MINT, a.currency, a.decimals, locale)} in test dollars</button></div>
      : !r.operator ? <div><h3>First, let this agreement move your test dollars</h3><p>The permission ends by itself after one hour.</p><button type="button" className="btn" onClick={() => go('The agreement may move your test dollars for one hour.', () => tx.send(a.token, tokenAbi, 'setOperator', [OURS.clause, Math.floor(Date.now() / 1000) + 3600], me))}>Allow it for one hour</button></div>
      : <><label htmlFor={when}><b>Which month is this payment for?</b><select id={when} value={period} onChange={(e) => setPeriod(Number(e.target.value))}>{months.map((m) => <option key={m} value={m}>{month(m, locale)}</option>)}</select></label>
        <div><p><b>Public forever:</b> that you tried to pay, the month and the time.<br /><b>Stays encrypted:</b> how much moved, and whether it was enough. If your balance is too small, nothing moves.</p>
          <button type="submit" className="btn">Pay the amount now due in test dollars</button><p className="word" style={{ marginTop: 8 }}>Primus&apos;s fee is {bnb(r.pay, locale)}, plus a small network fee.</p></div>
        <div><h3>Not sure you have enough?</h3><p>Your balance is encrypted too, so this page cannot tell you. Test dollars are free. The amount you get here is public.</p><button type="button" className="btn alt" onClick={() => go('You have more test dollars now.', () => tx.send(a.token, tokenAbi, 'mint', [MINT], me, r.mint))}>Get {money(MINT, a.currency, a.decimals, locale)} more in test dollars</button></div></>}
    <Outcome s={tx} checkAgain={tx.checkAgain} done={did} />
  </form>;
}

export function Share({ a, wallet, reload }: { a: Agreement; wallet: Wallet; reload: (since?: number) => Promise<void> }) {
  const me = wallet.address!, id = useId(), tx = useSend(wallet.signer, reload);
  const steps = [0, ...a.changes.filter((c) => c.done).map((c) => c.step)], mine = (s: number) => a.shared.find((x) => x.step === s && same(x.by, me)), free = steps.filter((s) => !mine(s));
  const name = (s: number) => (s === 0 ? 'The starting amount' : steps.length > 2 ? `The amount after change ${s}` : 'The new amount');
  const [step, setStep] = useState(free[0]), [to, setTo] = useState(''), [wrong, setWrong] = useState('');
  const typed = to.trim(), check = (v: string) => (!v ? 'Paste the address of the person who should read it.' : !ethers.isAddress(v) ? 'This is not a full address. It starts with 0x and has 42 characters.' : same(v, a.payer) || same(v, a.payee) ? 'Both parties can already read it.' : '');
  return <form className="fields" noValidate onSubmit={(e) => { e.preventDefault(); if (tx.busy) return; const w = check(typed); setWrong(w); if (w) { document.getElementById(id)?.focus(); return; } void tx.send(OURS.clause, clauseAbi, 'addReader', [a.id, step, ethers.getAddress(typed)], me); }}>
    {steps.filter(mine).map((s) => <p key={s}>{name(s)}: you already shared it with <Address a={mine(s)!.reader} />.</p>)}
    {free.length > 0 && step !== undefined && !mine(step) && <><fieldset><legend>Which amount?</legend>{free.map((s) => <label key={s}><input type="radio" name="step" checked={s === step} onChange={() => setStep(s)} />{name(s)}</label>)}</fieldset>
      <label htmlFor={id}><b>Who may read it?</b><small id={id + 'h'}>The address of an accountant, a court or an auditor. You can choose one person for each amount.</small>
        <input id={id} className="code" type="text" autoComplete="off" spellCheck={false} value={to} aria-invalid={!!wrong} aria-describedby={`${id}h ${id}e`} onChange={(e) => { setTo(e.target.value); if (wrong) setWrong(check(e.target.value.trim())); }} /></label>
      <p id={id + 'e'} role="alert" className="mark bad" style={{ margin: 0 }}>{wrong}</p>
      <div className="box"><b>This cannot be taken back.</b><p>They can read this amount from now on. Everyone can see that you shared it, and with which address. If they know one amount, they can work out the others from the public percentage.</p>
        <button type="submit" className="btn">{ethers.isAddress(typed) ? `Let ${short(typed)} read this amount` : 'Let this address read the amount'}</button></div></>}
    <Outcome s={tx} checkAgain={tx.checkAgain} done="Shared. They can read this amount now." />
  </form>;
}
