import test from 'node:test';
import assert from 'node:assert/strict';
import { calcCents, isSum, pressKey, tidySum } from '../public/js/domain/calc.js';
import { categoryBook, seedCategories } from '../public/js/domain/categories.js';
import { dueEntries, nextRepeat, repeatDate, repeatOf } from '../public/js/domain/repeats.js';
import { byCategory, flow, suggestMerchants } from '../public/js/domain/ledger.js';
import { weeksOf } from '../public/js/domain/dates.js';
import { computeMiles } from '../public/js/domain/miles.js';
import { card, txn } from './helpers.js';

test('calculator: order of operations, exact cents, rounding and bad input', () => {
  for (const [text, want] of [['12.50', 1250], ['S$1,234.5', 123450], ['12.5+3×2', 1850], ['10÷3', 333], ['20÷3', 667], ['0.1+0.2', 30], ['100−30−20', 5000], ['.5', 50], ['5.', 500], ['1.005×1', 101], ['5-8', -300]]) assert.equal(calcCents(text), want, text);
  for (const bad of ['', '+', '5+', '5++3', '1÷0', 'abc', '1.2.3', '(1)', '1e5', '-5']) assert.equal(calcCents(bad), null, bad);
  assert.equal(isSum('12.50'), false); assert.equal(isSum('12-3'), true);
});
test('keypad: a second decimal point is ignored, and a sum still being typed counts so far', () => {
  const type = (keys) => [...keys].reduce(pressKey, '');
  for (const [keys, want] of [['5..5', '5.5'], ['1.2.3', '1.23'], ['1.5+2.5', '1.5+2.5'], ['+5', '5'], ['12+×3', '12×3'], ['3−−1', '3−1'], ['5.+2', '5.+2']]) assert.equal(type(keys), want, keys);
  for (const [text, want] of [['12.5+', '12.5'], ['12.5+ ', '12.5'], ['9−', '9'], ['9-', '9'], ['9*', '9'], ['4+5', '4+5'], ['', '']]) assert.equal(tidySum(text), want, text);
});
test('categories: names, parents, miles type, hidden and unknown ids', () => {
  const b = categoryBook([...seedCategories(), { id: 'kopi', name: 'Kopi', kind: 'expense', parentId: 'dining', order: 1 }, { id: 'gym', name: 'Gym', kind: 'expense', milesType: 'health', order: 99, hidden: true }]);
  assert.equal(b.fullName('kopi'), 'Dining: Kopi');
  assert.equal(b.root('kopi'), 'dining');
  assert.equal(b.milesType('kopi'), 'dining');
  assert.equal(b.milesType('gym'), 'health');
  assert.equal(b.name('gone'), 'No Category');
  assert.equal(b.top('expense').some((c) => c.id === 'gym'), false);
  assert.deepEqual(b.children('dining').map((c) => c.id), ['kopi']);
});
test('a custom category earns miles as its linked type', () => {
  const t = txn(10000, { category: 'kopi', milesType: 'insurance' });
  assert.equal(computeMiles(card('uob-pv'), [t]).byTxn.get(t.id).miles, 0);
});
test('repeats: month ends, next date, no repeats of deleted or unusable entries', () => {
  const rep = { id: 'r', every: 'month', start: '2027-01-31', template: { type: 'expense', amountCents: 500, accountId: 'c1' } };
  assert.deepEqual([0, 1, 2].map((n) => repeatDate(rep, n)), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.equal(repeatDate({ every: 'year', start: '2028-02-29' }, 1), '2029-02-28');
  assert.equal(nextRepeat(rep, '2027-02-28'), '2027-03-31');
  const have = new Set(['rep:r:2027-02-28']);
  assert.deepEqual(dueEntries([rep], have, () => true, '2027-03-31').map((t) => t.date), ['2027-01-31', '2027-03-31']);
  assert.equal(dueEntries([rep], have, () => false, '2027-03-31').length, 0);
});
test('totals, category sums and weeks', () => {
  const list = [txn(1000), txn(200, { type: 'refund' }), txn(5000, { type: 'income' }), txn(99, { type: 'transfer' })];
  assert.deepEqual(flow(list), { income: 5000, spent: 800, net: 4200 });
  assert.equal(byCategory(list).get('dining'), 800);
  assert.deepEqual(weeksOf('2027-01').at(0), ['2026-12-27', '2027-01-02']);
  assert.deepEqual(weeksOf('2027-01').at(-1), ['2027-01-31', '2027-02-06']);
  assert.equal(weeksOf('2026-02').length, 4);
});
test('merchant suggestions use the latest entry and put the best match first', () => {
  const list = [txn(1, { merchant: 'Kopi Stall', category: 'dining' }), txn(2, { merchant: 'kopi stall', date: '2027-02-01', category: 'delivery' }), txn(3, { merchant: 'My Kopi' }), txn(4, { merchant: 'Grab' })];
  const s = suggestMerchants(list, 'kop', 'expense');
  assert.deepEqual(s.map((t) => t.merchant), ['kopi stall', 'My Kopi']);
  assert.equal(s[0].category, 'delivery');
});
test('a daily repeat carries on for many years', () => {
  const rep = { id: 'd', every: 'day', start: '2021-01-01', template: { type: 'expense', amountCents: 500, accountId: 'c1' } };
  assert.equal(dueEntries([rep], new Set(), () => true, '2027-01-01').at(-1).date, '2027-01-01');
});
test('a repeat added to a saved entry leaves the past alone, and keeps its day of the month', () => {
  const rep = { id: 'r', every: 'month', start: '2026-08-31', after: '2027-01-02', from: 'salary', template: { type: 'income', amountCents: 500, accountId: 'a' } };
  assert.equal(nextRepeat(rep, '2027-01-02'), '2027-01-31');
  assert.deepEqual(dueEntries([rep], new Set(), () => true, '2027-02-28').map((t) => t.date), ['2027-01-31', '2027-02-28']);
  assert.equal(nextRepeat({ ...rep, start: '2027-03-10', after: '2027-03-10' }, '2027-01-02'), '2027-04-10', 'an entry dated ahead is not added twice');
  assert.equal(repeatOf([rep], 'salary'), rep); assert.equal(repeatOf([rep], 'rep:r:2027-01-31'), rep); assert.equal(repeatOf([rep], 'rep:rr:2027-01-31'), undefined);
});
