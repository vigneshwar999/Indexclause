'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import type { Agreement } from '../lib/agreement';
import { useAgreement } from '../lib/hooks';
import { accessAbi, KNOWN, OURS, PRIMUS, ALSO_RECORDED, registryAbi, SOURCE, verifierAbi } from '../lib/contracts';
import { read } from '../lib/node';
import { checkProof, type Finding, type ProofFile } from '../lib/proof';
import { index, month, percent } from '../lib/sum';
import { Facts, Reading } from './AgreementView';
import { Address, Cross, Tick, Tx, useLocale } from './ui';
import { hidden, hiddenResult, Worksheet } from './Worksheet';

type Report = { at: Date; rules: Finding[]; months: { month: number; found?: Finding[]; file?: ProofFile; missing?: string }[] };

async function inspect(a: Agreement): Promise<Report> {
  const change = a.changes[Math.max(0, a.currentStep - 1)], used = [change.now.month, change.start.month], all = [...new Set([...used, ...ALSO_RECORDED])];
  const live = await read(async (p) => {
    const registry = new ethers.Contract(OURS.registry, registryAbi, p), series = await registry.SERIES_ID();
    const [entries, key, opened] = await Promise.all([
      Promise.all(all.map((m) => registry.entry(series, m))), new ethers.Contract(OURS.verifier, verifierAbi, p).ATTESTOR() as Promise<string>,
      change.done ? new ethers.Contract(PRIMUS.access, accessAbi, p).isAllowed(change.done.handle, ethers.Wallet.createRandom().address) as Promise<boolean> : Promise.resolve(false)]);
    return { entries, key, opened };
  });
  const months = await Promise.all(all.map(async (m, i) => {
    const { status, e } = live.entries[i];
    if (Number(status) === 0) return { month: m, missing: 'Nobody has recorded a proof for this month yet.' };
    const r = await fetch(`/proofs/${m}.json`).catch(() => null);
    if (!r?.ok) return { month: m, missing: 'The chain holds a proof for this month, but this website has no copy of it to check.' };
    const file = (await r.json()) as ProofFile;
    return { month: m, file, found: checkProof(file, m, { status: Number(status), value: Number(e.value), attestor: e.attestor, proof: e.proof }) };
  }));
  const rules: Finding[] = [{ label: "Our contract trusts only Primus's key", ok: live.key === PRIMUS.proofKey, detail: live.key }];
  if (change.done) {
    const d = change.done, ppm = d.indexNow * 1_000_000, [m, q] = ppm < change.floorPpm * d.indexBase ? [change.floorPpm, 1_000_000] : ppm > change.capPpm * d.indexBase ? [change.capPpm, 1_000_000] : [d.indexNow, d.indexBase];
    rules.push({ label: 'The percentage follows from the two numbers and the agreed limits', ok: m === d.multiplier && q === d.divisor, detail: `${d.multiplier} divided by ${d.divisor} is ${percent(d.multiplier, d.divisor, 'en-US')}` },
      { label: 'A stranger may not open the amount', ok: live.opened === false, detail: "Asked Primus's access list about an address made up just now" });
  }
  return { at: new Date(), rules, months };
}

const Found = ({ list }: { list: Finding[] }) => <ul className="found">{list.map((f) => <li key={f.label} className={f.ok ? '' : 'bad'}><div>{f.ok ? <Tick /> : <Cross />}<span className="sr">{f.ok ? 'Passed' : 'Failed'}</span></div><b>{f.label}</b><span>{f.detail}</span></li>)}</ul>;

export function CheckView({ id }: { id: number }) {
  const { state, data: a, reload } = useAgreement(id), locale = useLocale(), [report, setReport] = useState<Report | 'failed'>(), [running, setRunning] = useState(false);
  const run = useCallback(async () => { if (!a) return; setRunning(true); try { setReport(await inspect(a)); } catch { setReport('failed'); } setRunning(false); }, [a]);
  useEffect(() => { void run(); }, [run]);
  const done = report && report !== 'failed' ? report : undefined;
  useEffect(() => { if (done && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView(); }, [!!done]); // eslint-disable-line react-hooks/exhaustive-deps

  if (state !== 'ready' || !a) return <main id="main" className="sheet public">{state !== 'ready' && <Reading state={state} reload={() => reload()} id={id} />}</main>;
  const change = a.changes[Math.max(0, a.currentStep - 1)], all = done ? [...done.rules, ...done.months.flatMap((m) => m.found ?? [])] : [], bad = all.filter((f) => !f.ok).length, gaps = done?.months.filter((m) => m.missing && [change.now.month, change.start.month].includes(m.month)).length ?? 0;
  return <main id="main"><div className="sheet public" style={{ marginTop: 10 }}>
    <div className="head"><div><h1>{!change.done ? 'This raise is not worked out yet' : report === 'failed' ? 'This raise could not be checked just now' : !done ? 'Checking this raise' : bad ? 'Something here does not add up' : gaps ? 'This raise could only partly be checked' : 'This raise followed the official index'}</h1><p>This is the public copy. Your browser reads BNB Testnet directly and checks Primus&apos;s signatures itself, without asking a server of ours.</p></div><div className="no">Agreement<b>No. {a.id}</b></div></div>
    <Worksheet id={a.id} change={change} title="Part A. This change" at={a.readAt} unit="cent" amount={{ start: hidden, next: hiddenResult }} />

    <section className="part" aria-label="The checks"><h2 className="bar">Part B. The checks <span>{done ? `Run at ${new Intl.DateTimeFormat(locale, { timeStyle: 'medium' }).format(done.at)}` : ''}</span></h2>
      <div className="foot" style={{ margin: '18px 0' }}><button type="button" className="btn" aria-disabled={running || undefined} onClick={() => { if (!running) void run(); }}>Check everything again</button>
        <p role="status">{running ? 'Checking…' : report === 'failed' ? '' : done ? (bad ? `${bad} of ${all.length} checks failed.` : gaps ? `${all.length} checks passed, but ${gaps} number could not be checked.` : `All ${all.length} checks passed.`) : ''}</p></div>
      {report === 'failed' && <div className="box bad" role="alert"><b>Could not run the checks.</b><p>The public nodes did not answer. This says nothing about the raise itself.</p></div>}
      {done && <Found list={done.rules} />}</section>
    {done?.months.map((m) => { const used = [change.now.month, change.start.month].includes(m.month), v = m.month === change.now.month ? change.now : change.start;
      return <section className="part" key={m.month} id={`proof-${m.month}`} aria-label={`Proof for ${month(m.month, locale)}`}><h2 className="bar">Proof for {month(m.month, locale)} <span>{used ? index(v.value) : 'Not used here, recorded as not published'}</span></h2>
        {m.missing && <p className="pad" style={{ padding: 14 }}>{m.missing}</p>}{m.found && <Found list={m.found} />}
        <div className="foot" style={{ marginTop: 12 }}>{KNOWN[`proof-${m.month}`] && <p><Tx hash={KNOWN[`proof-${m.month}`]}>See it being recorded on the chain</Tx></p>}</div>
        {m.file && <details className="pad"><summary>Show the raw proof</summary><pre tabIndex={0}>{JSON.stringify(m.file.proof, null, 1)}</pre></details>}</section>; })}

    <Facts a={a} letter="C" />
    <section className="part" aria-label="The contracts"><h2 className="bar">Part D. The contracts <span>Nobody owns them, and nobody can change them</span></h2><dl className="facts">
      {([['Agreements', OURS.clause], ['Official numbers', OURS.registry], ['Proof checker', OURS.verifier], ['Test dollars', OURS.token]] as const).map(([n, x]) => <div key={x}><dt>{n}</dt><dd><Address a={x} /><br /><a href={`${SOURCE}/${x}`} target="_blank" rel="noreferrer">Published source<span className="sr"> of {n} (opens Sourcify in a new tab)</span></a></dd></div>)}</dl>
      <div className="foot"><p>These checks have limits. Read <Link href="/limits">what this does not prove</Link>.</p></div></section>
  </div></main>;
}
