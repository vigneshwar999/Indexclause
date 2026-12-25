'use client';
import { useState } from 'react';
import { EXAMPLE } from '../lib/contracts';
import { raised } from '../lib/sum';
import { SAMPLE, SAMPLE_CHANGE } from '../lib/sample';
import { Copies, Money } from './ui';
import { hidden, hiddenResult, Worksheet } from './Worksheet';
export function Demo() {
  const [pub, setPub] = useState(false), d = SAMPLE_CHANGE.done!;
  const next = raised({ amount: SAMPLE.amount, multiplier: BigInt(d.multiplier), divisor: BigInt(d.divisor) });
  return <section aria-label="Sample agreement"><span className="sample">Sample agreement with a made-up amount. Try the two copies.</span>
    <Copies pub={pub} onChange={setPub} />
    <div className={`sheet ${pub ? 'public' : ''}`}><p className="sr" role="status">{pub ? 'Showing what everyone else sees. Both amounts are hidden.' : ''}</p>
      <Worksheet id={EXAMPLE} change={SAMPLE_CHANGE} title="How the raise is worked out" unit="cent" amount={pub ? { start: hidden, next: hiddenResult } : {
        start: { value: <Money {...SAMPLE} units={SAMPLE.amount} />, note: 'Private to you, the other party and anyone you share it with.' },
        next: { value: <Money {...SAMPLE} units={next} />, note: 'In a real agreement this is calculated while encrypted, then opened on your device.' } }} /></div></section>;
}
