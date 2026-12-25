import type { Change, Month } from './agreement';
import { PRIMUS } from './contracts';
// The home page's sample. The two index numbers are real and proven on BNB Testnet. The amounts are made up.
const month = (m: number, value: number): Month => ({ month: m, status: 1, value, otherValue: 0, seenAt: 1798193114, attestor: PRIMUS.proofKey, proof: '' });
export const SAMPLE = { amount: 200000n, currency: 'USD', decimals: 2 };
export const SAMPLE_CHANGE: Change = {
  step: 1, dueAt: 1798156800, floorPpm: 1_000_000, capPpm: 1_050_000, now: month(202611, 336040), start: month(202511, 324122),
  done: { handle: '', indexNow: 336040, indexBase: 324122, source: 0, baseSource: 0, multiplier: 336040, divisor: 324122, madeAt: 1798156800 },
};
