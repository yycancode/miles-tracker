import test from 'node:test';
import assert from 'node:assert/strict';
import { budgetPace } from '../public/js/domain/ledger.js';

test('a budget’s average by today, and what’s left for each day', () => {
  // S$310 over 31 days is S$10 a day. By the 21st that's S$210, and S$110 is left for 11 days, counting today.
  assert.deepEqual(budgetPace(31000, 20000, '2027-01', '2027-01-21'), { from: '2027-01-21', to: '2027-01-31', days: 11, perDayCents: 1000, averageCents: 21000, share: 21 / 31 });
  assert.equal(budgetPace(31000, 20005, '2027-01', '2027-01-21').perDayCents, 999, 'never rounds up past the budget');
  assert.deepEqual([budgetPace(31000, 40000, '2027-01', '2027-01-21').perDayCents, budgetPace(31000, 30000, '2027-01', '2027-01-31').perDayCents], [0, 1000]);
  assert.equal(budgetPace(28000, 0, '2028-02', '2028-02-01').days, 29);
});
test('a past month has no days left, and a later one has all of them but no average yet', () => {
  assert.equal(budgetPace(31000, 20000, '2026-12', '2027-01-21'), null);
  assert.deepEqual(budgetPace(28000, 0, '2027-02', '2027-01-21'), { from: '2027-02-01', to: '2027-02-28', days: 28, perDayCents: 1000, averageCents: null, share: null });
});
