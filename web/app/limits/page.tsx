import type { Metadata } from 'next';
import Link from 'next/link';
import { EXAMPLE } from '../../lib/contracts';
export const metadata: Metadata = { title: 'What this does not prove' };
const LIMITS: [string, string][] = [
  ['It does not prove the index is fair', 'The proof shows what the US Bureau of Labor Statistics website returned at that moment. It does not show that this index is a good measure for your rent or salary, or that BLS got it right.'],
  ['It relies on Primus for the number', "Primus's key signs what its machine saw. If that key were stolen or misused, a false number could be recorded. Our contract trusts one key, and that cannot be changed later."],
  ['It relies on Primus for privacy', 'The sums are done by machines that Primus runs today. Opening an amount takes answers from at least two key holders. If enough of them worked together, they could read the amounts.'],
  ['Only the amount is hidden', 'Both addresses, the dates, the percentage, every payment attempt and everyone an amount is shared with are public forever.'],
  ['One leaked amount reveals the rest', 'The percentages are public. Anyone who learns one amount can work out the others.'],
  ['Sharing cannot be taken back', 'Once someone can read an amount, they always can. Either party can also simply tell other people.'],
  ['It does not move real money', 'Payments here use test dollars with no value. The contract can check, while encrypted, whether a test payment was enough. It cannot make anyone pay.'],
  ['It is not audited', 'The code is public and tested, but no outside expert has reviewed it. Two full agreements have been run on the test network. Limits, floors and missing months were tested only on our own computer.'],
  ['It is not legal advice', 'An entry on a blockchain may not count as a signed contract where you live. Some places limit rent increases by law.'],
];
export default function Limits() {
  return <main id="main"><div className="prose"><h1>What this does not prove</h1><p>IndexClause shows that a raise followed an official number, while the amount stays encrypted. These are the things it cannot show.</p></div>
    <div className="sheet">{LIMITS.map(([t, d], i) => <section className="truths" key={t} style={i === 0 ? { borderTop: '1px solid var(--rule)' } : undefined}><div className="n">{i + 1}</div><h2>{t}</h2><p>{d}</p></section>)}
      <div className="foot"><Link className="btn" href={`/check/${EXAMPLE}`}>Check a real raise</Link></div></div></main>;
}
