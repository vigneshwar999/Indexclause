import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkProof, proofHash, type ProofFile } from '../lib/proof';
import { bnb, index, limits, money, month, percent, raised } from '../lib/sum';
import { PRIMUS } from '../lib/contracts';

const file = (m: number) => JSON.parse(readFileSync(new URL(`../public/proofs/${m}.json`, import.meta.url), 'utf8')) as ProofFile;
// Read from the live registry on 25 December 2026.
const live = {
  202511: { status: 1, value: 324122, attestor: PRIMUS.proofKey, proof: '0xa40a16cdf9252e7601744f948772ac5b1cd36a75c11e4e4403e8873ee117b240' },
  202611: { status: 1, value: 336040, attestor: PRIMUS.proofKey, proof: '0xd8710f5f5181925ae143ef0ae05db864acb02b85b6edfc4876804e2eb45dcf33' },
  202510: { status: 2, value: 0, attestor: PRIMUS.proofKey, proof: '0xdf0318f9ef5f9117052ca5a93341c6601bb4a62507c307fb8ece0ae7668153f5' },
} as const;

describe('the sum', () => {
  it('matches the contract and the hand calculation', () => expect(raised({ amount: 200000n, multiplier: 336040n, divisor: 324122n })).toBe(207354n));
  it('rounds exact halves up', () => { expect(raised({ amount: 1n, multiplier: 1n, divisor: 2n })).toBe(1n); expect(raised({ amount: 1n, multiplier: 1n, divisor: 3n })).toBe(0n); });
  it('keeps every digit of the largest amount', () => {
    const top = 2n ** 40n - 1n;
    expect(money(top, 'USD', 2, 'en-US')).toBe('$10,995,116,277.75');
    expect(money(top, 'INR', 2, 'en-IN')).toBe('₹10,99,51,16,277.75');
    expect(money(raised({ amount: top, multiplier: 336040n, divisor: 324122n }), 'INR', 2, 'en-IN')).toBe('₹11,39,94,07,858.69');
  });
  it('writes numbers the way people read them', () => {
    expect(index(336040)).toBe('336.040'); expect(percent(336040, 324122, 'en-US')).toBe('+3.68%'); expect(month(202611, 'en-US')).toBe('November 2026');
    expect(limits(1_000_000, 1_050_000, 'en-US')).toBe('never lower, at most 5% higher than the start'); expect(bnb(74426500000000n, 'en-US')).toBe('0.000074 test BNB');
  });
});

describe('the proof check', () => {
  it.each([202511, 202611, 202510] as const)('accepts the real proof for %i', (m) => {
    expect(proofHash(file(m).proof)).toBe(live[m].proof);
    expect(checkProof(file(m), m, live[m]).map((f) => f.ok)).toEqual([true, true, true, true, true]);
  });
  const bad = (change: (f: ProofFile) => void, m: 202611 | 202510 = 202611, chain = live[m] as (typeof live)[202611]) => { const f = file(m); change(f); return checkProof(f, m, chain as never).filter((x) => !x.ok).length; };
  it('notices a changed number', () => expect(bad((f) => { f.proof.data = f.proof.data.replace('336.040', '399.999'); })).toBeGreaterThan(0));
  it('notices another website', () => expect(bad((f) => { f.proof.request.url = 'https://example.com'; })).toBeGreaterThan(0));
  it('notices a number taken from another row', () => expect(bad((f) => { f.row = 1; })).toBeGreaterThan(0));
  it('notices a broken signature', () => expect(bad((f) => { f.proof.signatures = ['0x00']; })).toBeGreaterThan(0));
  it('notices when the chain holds a different number', () => expect(checkProof(file(202611), 202611, { ...live[202611], value: 336041 }).filter((x) => !x.ok).length).toBe(1));
  it('says which two numbers differ', () => { const f = file(202611); f.proof.data = f.proof.data.replace('336.040', '399.999'); expect(checkProof(f, 202611, live[202611]).at(-1)!.detail).toBe('The proof says 399.999, the chain says 336.040'); });
  it('notices a proof for the wrong month', () => expect(checkProof(file(202511), 202611, live[202611]).filter((x) => !x.ok).length).toBeGreaterThan(0));
});
