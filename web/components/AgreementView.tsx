'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readable, same, type Agreement } from '../lib/agreement';
import { useAgreement } from '../lib/hooks';
import { EXAMPLE, KNOWN } from '../lib/contracts';
import { Opening, openingGas, type Step } from '../lib/open';
import { read } from '../lib/node';
import { explain, type Problem } from '../lib/problem';
import { bnb, day, moment, month } from '../lib/sum';
import { useWallet, type Wallet } from '../lib/wallet';
import { Pay, Share } from './Actions';
import { Address, Copies, Cross, Line, Money, Tick, Tx, useLocale } from './ui';
import { hidden, hiddenResult, RULES, Worksheet, type Private } from './Worksheet';

const STEPS: [Step, string][] = [['ready', 'Checking that Primus has finished the amounts'], ['sign', 'Sign in your wallet. This is free'], ['send', 'Approve the request in your wallet'], ['chain', 'Waiting for BNB Testnet'], ['primus', 'Waiting for Primus'], ['open', 'Opening on this device']];

export function Reading({ state, reload, id }: { state: 'loading' | 'missing' | 'failed'; reload: () => void; id: number }) {
  if (state === 'loading') return <div className="pad" role="status"><h1>Agreement No. {id}</h1><p>Reading it from BNB Testnet. This usually takes a second or two.</p></div>;
  if (state === 'missing') return <div className="pad"><h1>There is no agreement No. {id}</h1><p>Check the number in the address of this page.</p><Link className="btn" href={`/agreement/${EXAMPLE}`}>Open the example agreement</Link></div>;
  return <div className="pad" role="alert"><h1>Could not read agreement No. {id}</h1><p>None of the three public nodes answered. The agreement itself is not affected.</p><button type="button" className="btn" onClick={reload}>Try again</button></div>;
}

export function Facts({ a, me, letter }: { a: Agreement; me?: string; letter: string }) {
  const locale = useLocale(), next = a.changes.find((c) => !c.done), who = (x: string) => <><Address a={x} />{same(x, me) && ' (you)'}</>;
  const state = ['', 'Offered, waiting for the other party', `Signed on ${a.signedAt ? day(a.signedAt, locale) : ''}`, `Ended on ${day(a.endedAt, locale)}`, 'Withdrawn'][a.state];
  return <section className="part" aria-label="The agreement"><h2 className="bar">Part {letter}. The agreement <span>Public forever</span></h2><dl className="facts">
    <div><dt>Paid by</dt><dd>{who(a.payer)}</dd></div><div><dt>Paid to</dt><dd>{who(a.payee)}</dd></div>
    <div><dt>Changes with</dt><dd>US consumer prices, not seasonally adjusted</dd></div><div><dt>If a month is missing</dt><dd>{RULES[a.rule]}</dd></div>
    <div><dt>State</dt><dd>{state}</dd></div><div><dt>Ends</dt><dd>{a.endsAt ? day(a.endsAt, locale) : 'When both agree to end it'}</dd></div>
    <div><dt>Next change</dt><dd>{next && a.state === 2 ? `${day(next.dueAt, locale)}, using ${month(next.now.month, locale)}` : 'None agreed'}</dd></div><div><dt>Shared with</dt><dd>{a.shared.length ? a.shared.map((s) => <span key={s.step + s.by} style={{ display: 'block' }}><Address a={s.reader} />, {s.step === 0 ? 'starting amount' : 'new amount'}</span>) : 'Nobody'}</dd></div>
  </dl></section>;
}

function Connect({ wallet, a, problem, run }: { wallet: Wallet; a: Agreement; problem?: Problem; run: (f: () => Promise<void>) => void }) {
  const role = same(wallet.address, a.payer) ? 'You are the one who pays. The other party can read the same amounts.' : same(wallet.address, a.payee) ? 'You are the one who gets paid. The other party can read the same amounts.' : null;
  return <><p>{wallet.state === 'on' ? role ?? (a.shared.some((s) => same(s.reader, wallet.address)) ? 'One of the parties shared an amount with you.' : 'This wallet is not part of this agreement, so the amounts stay hidden.')
    : wallet.state === 'none' ? 'No wallet found in this browser, so the amounts stay hidden. Everything else on this page is public.'
    : wallet.state === 'off' ? 'Connect the wallet of one of the two parties to open the amounts.' : 'Looking for your wallet.'}</p>
    <div style={{ marginTop: 14 }}>{wallet.state === 'off' && <button type="button" className="btn" onClick={() => run(wallet.connect)}>Connect wallet</button>}
      {wallet.wrongNetwork && <div className="box bad" role="alert"><b>Your wallet is on another network.</b><p>This agreement is on BNB Testnet.</p><button type="button" className="btn" onClick={() => run(wallet.switchNetwork)}>Switch to BNB Testnet</button></div>}
      {problem && <div className="box bad" role="alert" style={{ marginTop: 10 }}><b>{problem.title}</b><p>{problem.message}</p></div>}</div></>;
}

export function AgreementView({ id }: { id: number }) {
  const { state, data: a, stale, reload } = useAgreement(id), wallet = useWallet(), locale = useLocale();
  const [pub, setPub] = useState(false), [shown, setShown] = useState(true), [panel, setPanel] = useState<'pay' | 'share'>(), [connectProblem, setConnectProblem] = useState<Problem>();
  const [allowed, setAllowed] = useState<string[] | 'failed'>(), [price, setPrice] = useState<bigint>(), [open, setOpen] = useState<Map<string, bigint>>(new Map());
  const [busy, setBusy] = useState<{ line: string; step?: Step; tx?: string; problem?: Problem }>(), opening = useRef<Opening>(undefined), focus = useRef<string>(undefined);
  const handles = useMemo(() => (a ? [...new Set([a.startHandle, ...a.changes.flatMap((c) => (c.done ? [c.done.handle] : [])), ...a.payments.flatMap((p) => [p.handle, p.covered])])] : []), [a]);
  const me = wallet.state === 'on' && !wallet.wrongNetwork ? wallet.address : undefined, key = handles.join();

  useEffect(() => { setOpen(new Map()); setBusy(undefined); setPanel(undefined); opening.current = undefined; }, [me]); // another wallet never inherits open amounts
  useEffect(() => { let on = true; setAllowed(undefined); if (me && handles.length) readable(handles, me).then((x) => on && setAllowed(x), () => on && setAllowed('failed')); return () => { on = false; }; }, [me, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (me) read((p) => p.send('eth_gasPrice', [])).then((x) => setPrice(BigInt(x)), () => {}); }, [me]);
  useEffect(() => { if (focus.current && open.size) { document.getElementById('v-' + focus.current)?.focus(); focus.current = undefined; } }, [open]);

  const show = async (line: string) => {
    if (busy?.step && !busy.problem) return;
    setShown(true); const missing = (allowed as string[]).filter((h) => !open.has(h));
    if (!missing.length) return;
    try {
      if (!opening.current || opening.current.handles.join() !== missing.join()) opening.current = new Opening(await wallet.signer(), me!, missing);
      setBusy({ line, step: 'ready' });
      const got = await opening.current.run((step, tx) => setBusy({ line, step, tx }));
      opening.current = undefined; focus.current = line; setBusy(undefined); setOpen((old) => new Map([...old, ...got]));
    } catch (e) { setBusy({ line, problem: explain(e), tx: opening.current?.sent }); }
  };

  if (state !== 'ready' || !a) return <main id="main" className="sheet">{state !== 'ready' && <Reading state={state} reload={() => reload()} id={id} />}</main>;
  const party = same(me, a.payer) || same(me, a.payee), change = a.changes[Math.max(0, a.currentStep - 1)], unit = a.currency === 'USD' ? 'cent' : 'smallest unit';

  const wait = (line: string): ReactNode => {
    if (busy?.line !== line) return undefined;
    if (busy.problem) {
      const again = { rejected: 'Ask again', 'no-gas': 'Try again', 'no-answer': busy.tx ? 'Keep waiting' : 'Try again', unknown: 'Check again', refused: '', failed: 'Try again' }[busy.problem.kind];
      return <div className="box bad"><b>{busy.problem.title}</b><p>{busy.problem.message} {busy.tx && <Tx hash={busy.tx}>See the transaction</Tx>}</p>{again && <button type="button" className="btn" onClick={() => show(line)}>{again}</button>}</div>;
    }
    const at = STEPS.findIndex(([s]) => s === busy.step);
    return <div className="box"><b>Opening your amounts</b><ol className="steps">{STEPS.map(([s, words], i) => <li key={s} aria-current={i === at ? 'step' : undefined}>{i < at ? <Tick /> : <span className="dot">{i + 1}</span>}<span>{words}{i < at && <span className="sr"> (done)</span>}</span></li>)}</ol>{busy.tx && <p style={{ marginTop: 8 }}><Tx hash={busy.tx}>See the transaction</Tx></p>}</div>;
  };
  const secret: Private = (h, what, line) => {
    if (pub || !h) return hidden;
    const bar = (note: string) => ({ value: <span className="hid">Amount hidden</span>, note });
    if (!me) return bar(wallet.wrongNetwork ? 'Switch to BNB Testnet to open it.' : 'Private. Only people the two parties allow can read it.');
    if (allowed === undefined) return bar('Checking what this wallet may read…');
    if (allowed === 'failed') return bar('Could not check what this wallet may read. Reload the page to try again.');
    if (!allowed.includes(h)) return bar('This wallet may not read this amount.');
    const v = open.get(h);
    if (v !== undefined && shown) return { value: <span id={'v-' + line} tabIndex={-1}><Money units={v} currency={a.currency} decimals={a.decimals} /></span>, note: line === 'next' ? 'Calculated while encrypted, then opened on this device.' : 'Private to you, the other party and anyone it is shared with.' };
    if (line.startsWith('pay') && !open.size) return bar('Opens together with the amounts above.');
    const working = !!busy?.step && !busy.problem;
    return { value: <button type="button" className="hid" aria-disabled={working || undefined} onClick={() => show(line)}>{working && busy.line === line ? 'Opening…' : 'Show amount'}<span className="sr">: {what}</span></button>, note: v !== undefined ? 'Already opened. Showing it again is free.' : line === 'next' ? `One request opens every amount this wallet may read here. It takes about 6 to 17 seconds${price ? ` and costs about ${bnb(openingGas(allowed.filter((x) => !open.has(x)).length) * price, locale)}` : ''}.` : 'Hidden on this screen until you show it.', below: wait(line) };
  };
  const next = pub ? hiddenResult : secret(change.done?.handle, 'new amount', 'next'), anyOpen = !pub && shown && open.size > 0;

  return <main id="main"><Copies pub={pub} onChange={setPub} />
    <div className={`sheet ${pub ? 'public' : ''}`}>
      <p className="sr" role="status">{pub ? 'Showing what everyone else sees. Every amount is hidden.' : busy?.problem ? `${busy.problem.title} ${busy.problem.message}` : busy?.step ? STEPS.find(([s]) => s === busy.step)![1] : anyOpen ? 'The amounts are open.' : ''}</p>
      <div className="head"><div><h1>{pub ? (change.done ? 'This raise followed the official index' : 'This raise is not worked out yet') : party ? 'Your payment follows official inflation' : 'A payment that follows official inflation'}</h1>
        {pub ? <p>{change.done ? 'Anyone can check the official numbers and the percentage. The amounts are encrypted, and this page cannot open them.' : 'There is no new amount yet.'}</p> : <Connect wallet={wallet} a={a} problem={connectProblem} run={(f) => { setConnectProblem(undefined); f().catch((e) => setConnectProblem(explain(e))); }} />}</div>
        <div className="no">Agreement<b>No. {a.id}</b></div></div>
      {stale && <div className="box bad" role="alert" style={{ marginBottom: 18 }}><b>This page may be out of date.</b><p>The public nodes stopped answering. It shows what was true on {moment(a.readAt, locale)}.</p><button type="button" className="btn" onClick={() => reload()}>Read it again</button></div>}
      <Worksheet id={a.id} change={change} title="Part A. This change" at={a.readAt} unit={unit} amount={{ start: secret(a.startHandle, 'starting amount', 'start'), next }} />
      <div className="foot">{pub ? <><Link className="btn" href={`/check/${a.id}`}>Check this raise yourself</Link><p>Your browser asks BNB Testnet directly.</p></>
        : <>{anyOpen && <button type="button" className="btn alt" onClick={() => setShown(false)}>Hide the amounts</button>}{change.done && KNOWN[`raise-${a.id}-${change.step}`] && <p><Tx hash={KNOWN[`raise-${a.id}-${change.step}`]}>See the transaction that worked it out</Tx></p>}</>}</div>

      <section className="part" aria-label="Payments"><h2 className="bar">Part B. Payments <span>In test dollars</span></h2>
        {a.payments.length === 0 && <p className="pad" style={{ padding: '14px' }}>Nobody has paid yet.</p>}
        {a.payments.map((p, i) => { const line = `pay${i}`, s = secret(p.handle, `payment ${i + 1}`, line), ok = !pub && shown ? open.get(p.covered) : undefined;
          return <Line key={i} n={i + 1} label={`Payment for ${month(p.period, locale)}`} sub={`Tried on ${moment(p.paidAt, locale)}`} below={s.below}
            note={ok === 1n ? <><span className="mark"><Tick />Enough</span><span>It covered the amount due.</span></> : ok === 0n ? <><span className="mark bad"><Cross />Not enough</span><span>The balance was too small, so nothing moved.</span></> : s.note}>{s.value}</Line>; })}
        {!pub && party && a.state === 2 && <div className="foot" style={{ display: 'block' }}>
          <div className="foot" style={{ margin: 0, padding: 0 }}>{same(me, a.payer) && <button type="button" className="btn alt" aria-expanded={panel === 'pay'} onClick={() => setPanel(panel === 'pay' ? undefined : 'pay')}>Make a payment</button>}
            <button type="button" className="btn alt" aria-expanded={panel === 'share'} onClick={() => setPanel(panel === 'share' ? undefined : 'share')}>Share one amount</button></div>
          {panel === 'pay' && <section aria-label="Make a payment" style={{ marginTop: 22 }}><h2>Make a payment</h2><Pay a={a} wallet={wallet} reload={reload} /></section>}
          {panel === 'share' && <section aria-label="Share one amount" style={{ marginTop: 22 }}><h2>Share one amount</h2><Share a={a} wallet={wallet} reload={reload} /></section>}
        </div>}
      </section>
      <Facts a={a} me={pub ? undefined : me} letter="C" />
    </div></main>;
}
