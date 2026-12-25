import Link from 'next/link';
import { Demo } from '../components/Demo';
import { EXAMPLE } from '../lib/contracts';
export default function Home() {
  return <main id="main">
    <section className="hero"><h1><span>The raise is provable.</span> <span>The amount is private.</span></h1>
      <div><p>Two people agree that a rent or salary follows official inflation. Anyone can check the raise. Only they can read the amount, unless they share it.</p><Link href="/limits">What this does not prove</Link></div></section>
    <Demo />
    <section className="how"><h2>How it works</h2>
      <div><h3>1. The official number is proven</h3><p>Primus watches a connection to the US Bureau of Labor Statistics and signs what it returned. Our contract accepts the number only with that signature.</p><Link href={`/check/${EXAMPLE}`}>Check the proofs yourself</Link></div>
      <div><h3>2. The sum is done on the encrypted amount</h3><p>The contract multiplies the amount without ever opening it. The percentage is public. The amount is not.</p></div>
      <div><h3>3. Only the two parties can open it</h3><p>Each of them opens the result on their own device. They can also let one other person, such as an accountant, read a single amount.</p><Link href={`/agreement/${EXAMPLE}`}>See a real agreement on the test network</Link></div>
    </section>
  </main>;
}
