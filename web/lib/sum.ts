// The one place where the raise is worked out and numbers are turned into text.
export type Raise = { amount: bigint; multiplier: bigint; divisor: bigint };

/** Same sum as the contract: always from the starting amount, exact halves rounded up. */
export const raised = ({ amount, multiplier, divisor }: Raise) => (amount * multiplier + divisor / 2n) / divisor;

/** The amount in pieces, split after each group separator. A screen may wrap only there. */
export function moneyParts(units: bigint, currency: string, decimals: number, locale: string) {
  const scale = 10n ** BigInt(decimals), text = `${units / scale}.${String(units % scale).padStart(decimals, '0')}`;
  const all = new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    .formatToParts(text as unknown as number); // a string keeps every digit of a very large amount
  return all.reduce<string[]>((out, x, k) => { if (k && all[k - 1].type === 'group') out.push(x.value); else out[out.length - 1] += x.value; return out; }, ['']);
}
export const money = (...a: Parameters<typeof moneyParts>) => moneyParts(...a).join('');
/** Thousandths, as BLS prints them: 336.040. Always a point, because it must match the official page. */
export const index = (n: number) => (n / 1000).toFixed(3);
export const percent = (multiplier: number, divisor: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero' }).format(multiplier / divisor - 1);
export const month = (yyyymm: number, locale: string) =>
  new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(Math.floor(yyyymm / 100), (yyyymm % 100) - 1, 1)));
export const day = (seconds: number, locale: string) => new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(seconds * 1000));
export const moment = (seconds: number, locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(seconds * 1000)) + ' UTC';
export const bnb = (wei: bigint, locale: string) =>
  new Intl.NumberFormat(locale, { maximumSignificantDigits: 2 }).format(Number(wei) / 1e18) + ' test BNB';
/** "never lower, at most 5% higher" */
export function limits(floorPpm: number, capPpm: number, locale: string) {
  const p = (x: number) => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(Math.abs(x - 1_000_000) / 1_000_000);
  const low = floorPpm === 1_000_000 ? 'never lower' : floorPpm < 1_000_000 ? `at most ${p(floorPpm)} lower` : `at least ${p(floorPpm)} higher`;
  const high = capPpm === 1_000_000 ? 'never higher' : capPpm > 1_000_000 ? `at most ${p(capPpm)} higher` : `at least ${p(capPpm)} lower`;
  return `${low}, ${high} than the start`;
}
