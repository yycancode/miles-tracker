import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACES } from '../public/js/places.js';
import { CATEGORIES, METHODS } from '../public/js/presets.js';
import { isDate } from '../public/js/domain/dates.js';
import { livePromos, placeMiles, rankCards, rateFor } from '../public/js/domain/finder.js';
import { card, txn } from './helpers.js';

test('every place has sources, a check date, and promotions that end', () => {
  for (const p of PLACES) {
    assert.ok(isDate(p.checked) && p.sources.length && p.know.length, p.id);
    for (const url of [p.url, ...p.sources.map((s) => s[1]), ...p.promos.map((x) => x.url)]) { assert.equal(new URL(url).protocol, 'https:'); assert.doesNotMatch(url, /ref=|referral|utm_/); }
    for (const x of p.promos) { assert.ok(isDate(x.from) && isDate(x.until) && x.from <= x.until, p.id); assert.ok(!x.way || p.ways.some((w) => w.id === x.way)); }
    for (const w of p.ways) assert.ok(w.rate > 0 && CATEGORIES.some((c) => c.id === w.category) && METHODS.some((x) => x.id === w.method), w.id);
  }
});
test('a promotion applies to its last day, then the usual rate returns', () => {
  const p = PLACES.find((x) => x.id === 'pelago'); const way = p.ways[0];
  assert.equal(rateFor(p, way, '2027-01-03').rate, 7);
  assert.equal(rateFor(p, way, '2027-01-04').rate, 3);
  assert.equal(livePromos(p, '2027-01-04').length, 0);
});
test('S$100 on Pelago through Kris+: 700 miles, plus the best card with room in its cap', () => {
  assert.equal(placeMiles(10000, 7), 700); assert.equal(placeMiles(9999, 1.5), 149); assert.equal(placeMiles(10000, 1.15), 115);
  const ww = card('dbs-wwmc', { id: 'ww' }); const citi = card('citi-rewards', { id: 'citi' });
  const buy = { amountCents: 10000, date: '2027-01-05', category: 'travel', method: 'inapp' };
  const first = rankCards([citi, ww], [], buy);
  assert.deepEqual(first.map((r) => [r.card.id, r.miles]), [['ww', 400], ['citi', 40]]);
  const full = rankCards([citi, ww], [txn(100000, { accountId: 'ww', method: 'online', date: '2027-01-02' })], buy);
  assert.equal(full.find((r) => r.card.id === 'ww').miles, 40);
});
