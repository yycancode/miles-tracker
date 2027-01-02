import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMiles, capStatus, sumMiles, previewMiles, wholeMiles, mpd, changePicks } from '../public/js/domain/miles.js';
import { quarterStart, nextQuarter } from '../public/js/domain/dates.js';
import { card, txn } from './helpers.js';

const one = (preset, cents, extra) => { const t = txn(cents, extra); return wholeMiles(computeMiles(card(preset), [t]).byTxn.get(t.id).miles); };

test('published worked examples', () => {
  assert.equal(one('uob-pv', 999), 20);
  assert.equal(one('citi-rewards', 999, { method: 'online' }), 36);
  assert.equal(one('dbs-altitude', 5799), 74);
  assert.equal(one('dbs-altitude', 154), 2);
  assert.equal(one('dbs-altitude', 153), 0);
  assert.equal(one('uob-prvi', 999), 6); // 3 UNI$
  assert.equal(one('uob-prvi', 1000), 14); // 7 UNI$
  assert.equal(one('citi-pm', 2100), 25);
});
test('foreign base rates', () => {
  assert.equal(one('uob-prvi', 10000, { foreign: true }), 240);
  assert.equal(one('dbs-altitude', 10000, { foreign: true }), 220);
  assert.equal(one('citi-pm', 10000, { foreign: true }), 220);
  assert.equal(one('dbs-wwmc', 10000, { foreign: true, method: 'card' }), 120);
  assert.equal(one('dbs-wwmc', 10000, { foreign: true, method: 'online' }), 400);
});
test('DBS Woman’s World rounds base and bonus separately', () => {
  // 9.99/5 = 1.998 -> 1 base; x9 = 17.98 -> 17 bonus; 18 points = 36 miles
  assert.equal(one('dbs-wwmc', 999, { method: 'online' }), 36);
});
test('eligibility', () => {
  assert.equal(one('uob-pv', 10000, { method: 'card' }), 40);
  assert.equal(one('uob-pv', 10000, { method: 'online', category: 'travel' }), 40);
  assert.equal(one('citi-rewards', 10000, { method: 'online', category: 'travel' }), 40);
  assert.equal(one('citi-rewards', 10000, { method: 'inapp' }), 40);
  assert.equal(one('citi-rewards', 10000, { method: 'card', category: 'fashion' }), 400);
  assert.equal(one('hsbc-revo', 10000, { category: 'groceries' }), 33);
  assert.equal(one('hsbc-revo', 10000), 333);
  for (const p of ['uob-pv', 'citi-rewards', 'uob-prvi']) assert.equal(one(p, 10000, { category: 'insurance' }), 0);
});
test('overrides', () => {
  assert.equal(one('uob-pv', 10000, { category: 'insurance', milesMode: 'bonus' }), 400);
  assert.equal(one('uob-pv', 10000, { milesMode: 'base' }), 40);
  assert.equal(one('uob-pv', 10000, { milesMode: 'none' }), 0);
  assert.equal(one('hsbc-revo', 10000, { milesMode: 'exact', milesExact: 123 }), 123);
});
test('UOB caps are separate, and spend over a cap splits', () => {
  const c = card('uob-pv');
  const a = txn(50000); const b = txn(20000); const o = txn(60000, { method: 'online' });
  const r = computeMiles(c, [a, b, o]);
  assert.equal(r.byTxn.get(a.id).miles, 2000);
  assert.equal(r.byTxn.get(b.id).miles, 100 * 4 + 100 * 0.4);
  assert.equal(r.byTxn.get(o.id).miles, 2400);
  assert.deepEqual(capStatus(c, r, '2027-01-31').map((x) => x.left), [0, 0]);
  assert.deepEqual(capStatus(c, r, '2027-02-01').map((x) => x.left), [60000, 60000]);
});
test('UOB cap month follows posting date; DBS follows transaction date', () => {
  const late = { date: '2027-01-31', postDate: '2027-02-02', method: 'online' };
  const u = card('uob-pv'); const d = card('dbs-wwmc'); const t = txn(10000, late);
  assert.equal(capStatus(u, computeMiles(u, [t]), '2027-02-10')[1].used, 10000);
  assert.equal(capStatus(d, computeMiles(d, [t]), '2027-01-10')[0].used, 10000);
});
test('Citi cap is shared and resets the day after the statement', () => {
  const c = card('citi-rewards');
  const r = computeMiles(c, [
    txn(60000, { method: 'online', date: '2027-01-10' }), txn(60000, { method: 'card', category: 'fashion', date: '2027-01-11' }),
    txn(10000, { method: 'online', date: '2027-01-12' })]);
  assert.equal(capStatus(c, r, '2027-01-11')[0].left, 0);
  assert.equal(capStatus(c, r, '2027-01-12')[0].left, 90000);
  assert.equal(sumMiles(r), 1000 * 4 + 200 * 0.4 + 400);
});
test('monthly rounding: HSBC totals, and UOB bus and MRT fares', () => {
  const h = computeMiles(card('hsbc-revo'), [txn(150), txn(150)]);
  assert.equal([...h.byTxn.values()].reduce((s, e) => s + e.points, 0), 30);
  const fares = Array.from({ length: 10 }, () => txn(150, { category: 'transit' }));
  assert.equal(sumMiles(computeMiles(card('uob-pv'), fares)), 60);
});
test('a full refund cancels its miles and frees the cap', () => {
  const c = card('citi-rewards');
  const r = computeMiles(c, [txn(120000, { method: 'online' }), txn(120000, { method: 'online', type: 'refund' })]);
  assert.equal(sumMiles(r), 0);
  assert.equal(capStatus(c, r, '2027-01-05')[0].left, 100000);
});
test('preview uses remaining cap and ignores the saved copy of an edited entry', () => {
  const c = card('uob-pv'); const t = txn(60000);
  assert.equal(previewMiles(c, [t], t).miles, 2400);
  assert.equal(previewMiles(c, [t], txn(10000, { accountId: 'other' })).miles, 40);
});
test('displayed mpd', () => {
  assert.equal(mpd(10, card('hsbc-revo').rules), 3.33);
  assert.equal(mpd(2, card('uob-pv').rules), 4);
});
test('a refund in a later month takes back the bonus miles too, without adding room to that month’s cap', () => {
  const c = card('uob-pv');
  const r = computeMiles(c, [txn(60000, { date: '2027-01-05' }), txn(60000, { date: '2027-02-15', type: 'refund' })]);
  assert.equal(sumMiles(r), 0);
  assert.ok(capStatus(c, r, '2027-02-20').every((x) => x.used === 0 && x.left === x.limitCents));
});

// UOB's terms, August 2025: 1 UNI$ per S$5, plus 9 in your category, up to 1,800 bonus UNI$ a month (Lady's) or 1,350 for each of two (Solitaire).
const lady = (groups, extra = {}) => card('uob-ladys', { picks: [{ from: '2027-01-01', groups }], ...extra });
const total = (c, ...txns) => sumMiles(computeMiles(c, txns));
test('UOB Lady’s: only the chosen category earns the bonus, however you pay', () => {
  for (const method of ['tap', 'online', 'card', 'inapp']) assert.equal(total(lady(['dining']), txn(10000, { method })), 400);
  assert.equal(total(lady(['dining']), txn(10000, { category: 'delivery' })), 400);
  assert.equal(total(lady(['dining']), txn(10000, { category: 'groceries' })), 40);
  assert.equal(total(lady(['family']), txn(10000, { category: 'groceries' })), 400);
  assert.equal(total(lady(['transport']), txn(10000, { category: 'petrol' })), 400);
  assert.equal(total(lady(['dining']), txn(10000, { category: 'insurance' })), 0);
  assert.equal(total(card('uob-ladys'), txn(10000)), 40); // nothing chosen yet
});
test('UOB Lady’s: the cap is S$1,000 a month, and small purchases add up for the bonus', () => {
  assert.equal(total(lady(['dining']), txn(150000)), 4000 + 200);
  // S$3.50 three times is S$10.50: no base miles, and two full S$5 blocks of bonus, 18 UNI$.
  assert.equal(total(lady(['dining']), ...[1, 2, 3].map(() => txn(350))), 36);
});
test('UOB Lady’s Solitaire: two categories, S$750 each, with no sharing', () => {
  const c = card('uob-ladys-solitaire', { picks: [{ from: '2027-01-01', groups: ['dining', 'travel'] }] });
  assert.equal(total(c, txn(75000), txn(75000, { category: 'travel' })), 6000);
  assert.equal(total(c, txn(150000)), 3000 + 300);
  const caps = capStatus(c, computeMiles(c, [txn(50000, { category: 'travel' })]), '2027-01-10');
  assert.deepEqual(caps.map((x) => [x.name, x.used]), [['Dining', 0], ['Travel', 50000]]);
});
test('changing category starts next quarter and leaves past miles alone', () => {
  const march = txn(10000, { date: '2027-03-30' }); const april = txn(10000, { date: '2027-04-02' });
  const before = lady(['dining']); const after = lady(['dining'], { picks: changePicks(before.picks, ['travel'], '2027-04-01') });
  assert.equal(total(before, march), 400); assert.equal(total(after, march), 400); assert.equal(total(after, april), 40);
  assert.equal(total(after, txn(10000, { date: '2027-04-02', category: 'travel' })), 400);
  // The bank goes by posting date.
  assert.equal(total(after, { ...march, postDate: '2027-04-01' }), 40);
  // Changing your mind before it starts replaces it.
  assert.deepEqual(changePicks(after.picks, ['fashion'], '2027-04-01'), [before.picks[0], { from: '2027-04-01', groups: ['fashion'] }]);
  assert.deepEqual([quarterStart('2027-02-10'), nextQuarter('2027-02-10'), nextQuarter('2027-12-31')], ['2027-01-01', '2027-04-01', '2028-01-01']);
});

// From the banks' own terms, read on 2 January 2027. What S$100 earns, in miles, by way of paying.
const ways = (preset, category, extra = {}) => ['tap', 'card', 'online', 'inapp'].map((method) => one(preset, 10000, { category, method, ...extra }));
test('Citi Rewards: a phone tap always earns 0.4 mpd, and the card itself earns 4 at department stores and clothes, shoe and bag shops', () => {
  for (const c of ['dining', 'groceries', 'shopping', 'health']) assert.deepEqual(ways('citi-rewards', c), [40, 40, 400, 40], c);
  assert.deepEqual(ways('citi-rewards', 'fashion'), [40, 400, 400, 40]);
  assert.deepEqual(ways('citi-rewards', 'ride'), [40, 40, 400, 40]);
  assert.deepEqual(ways('citi-rewards', 'travel'), [40, 40, 40, 40]);
});
test('Citi cards earn nothing on buses and trains', () => {
  for (const p of ['citi-rewards', 'citi-pm']) assert.deepEqual(ways(p, 'transit'), [0, 0, 0, 0], p);
});
test('UOB Preferred: only the phone earns the tap bonus, except on buses and trains, where the card counts too', () => {
  assert.deepEqual(ways('uob-pv', 'dining'), [400, 40, 400, 400]);
  assert.deepEqual(ways('uob-pv', 'ride'), [400, 40, 40, 40]);
  const c = card('uob-pv'); const fares = [txn(300, { category: 'transit', method: 'card' }), txn(200, { category: 'transit', method: 'tap' })];
  const r = computeMiles(c, fares); assert.equal(sumMiles(r), 20);
  assert.deepEqual(capStatus(c, r, '2027-01-10').map((x) => x.used), [500, 0]); // shares the phone tap cap
  assert.deepEqual(ways('uob-pv', 'transit').slice(0, 2), [400, 400]);
});
test('UOB PRVI Miles: fares are added up over the month before rounding', () => {
  assert.equal(sumMiles(computeMiles(card('uob-prvi'), Array.from({ length: 10 }, () => txn(150, { category: 'transit' })))), 20); // S$15 is 10.5 UNI$, rounded down a block at a time
  assert.equal(one('uob-prvi', 150), 0);
});
test('HSBC Revolution: tapping and online both count, but not food delivery, supermarkets or buses', () => {
  for (const c of ['dining', 'fashion', 'shopping', 'ride', 'travel']) assert.deepEqual(ways('hsbc-revo', c), [333, 333, 333, 333], c);
  for (const c of ['delivery', 'groceries', 'transit', 'petrol']) assert.deepEqual(ways('hsbc-revo', c), [33, 33, 33, 33], c);
});
test('DBS Woman’s World: only online and in-app count, not tapping', () => {
  assert.deepEqual(ways('dbs-wwmc', 'dining'), [40, 40, 400, 400]);
});
test('cards with one rate earn it however you pay', () => {
  for (const [p, miles] of [['uob-prvi', 140], ['dbs-altitude', 130], ['citi-pm', 120]]) assert.deepEqual(ways(p, 'dining'), [miles, miles, miles, miles], p);
});
