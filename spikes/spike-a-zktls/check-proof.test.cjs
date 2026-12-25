// Offline tests for the acceptance rules in prove-month.cjs. Run: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkProof, resolvesFor, URL_PINNED } = require('./prove-month.cjs');

const proof = (over = {}, data = {}, i = 0) => ({
  request: [{ url: URL_PINNED, method: 'GET', header: '', body: '' }],
  responseResolve: [{ oneUrlResponseResolve: resolvesFor(i)[0] }],
  data: JSON.stringify({ seriesID: 'CUUR0000SA0', year: '2026', period: 'M11', value: '336.040', ...data }),
  ...over,
});
const withPath = (key, parsePath) => { const p = proof(); p.responseResolve[0].oneUrlResponseResolve = p.responseResolve[0].oneUrlResponseResolve.map((f) => (f.keyName === key ? { ...f, parsePath } : f)); return p; };

test('accepts a published month', () => assert.deepEqual(checkProof(proof()), { year: 2026, month: 11, status: 'published', thousandths: 336040 }));
test('reads October 2025 as not published, never as a number', () => assert.deepEqual(checkProof(proof({}, { year: '2025', period: 'M10', value: '-' }, 14)), { year: 2025, month: 10, status: 'not published' }));
test('rejects the seasonally adjusted series', () => assert.throws(() => checkProof(proof({}, { seriesID: 'CUSR0000SA0' })), /wrong series/));
test('rejects the annual average M13', () => assert.throws(() => checkProof(proof({}, { period: 'M13', value: '321.943' })), /not a month/));
test('rejects another host', () => assert.throws(() => checkProof(proof({ request: [{ url: URL_PINNED.replace('api.bls.gov', 'api.bls.gov.evil.example'), method: 'GET', body: '' }] })), /wrong URL/));
test('rejects a value from a different element than its date', () => assert.throws(() => checkProof(withPath('value', '$.Results.series[0].data[3].value')), /different elements/));
test('rejects a value read from another field', () => assert.throws(() => checkProof(withPath('value', '$.Results.series[0].data[0].year')), /wrong value path/));
test('rejects text shifted from the URL into the method', () => assert.throws(() => checkProof(proof({ request: [{ url: URL_PINNED.slice(0, -1), method: '0GET', body: '' }] })), /wrong URL/));
test('rejects values that are not exactly three decimals', () => { for (const v of ['336.04', '336', '', ' 336.040', '1e3', '-1.000']) assert.throws(() => checkProof(proof({}, { value: v })), /bad value/); });
