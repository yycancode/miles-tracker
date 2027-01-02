import test from 'node:test';
import assert from 'node:assert/strict';
import { shareOut, personEffect, outstanding, friendsPart } from '../public/js/domain/split.js';
import { flow, byCategory, cardStatements, cardOwed } from '../public/js/domain/ledger.js';
import { computeMiles } from '../public/js/domain/miles.js';
import { emptyState, validateState } from '../public/js/backup.js';
import { card, txn } from './helpers.js';

const people = (...ids) => ids.map((id) => ({ id, cents: 0, weight: 1 }));
const dinner = () => txn(12000, { split: shareOut(12000, { mode: 'equal', mine: 1, people: people('a', 'b', 'c') }) });
const owes = (id, list) => list.reduce((n, t) => n + personEffect(id, t), 0);

test('dinner for four: S$120 on the card and for miles, S$30 spent, S$90 owed', () => {
  const t = dinner(); const c = card('uob-pv');
  assert.deepEqual(flow([t]), { income: 0, spent: 3000, net: -3000 });
  assert.equal(byCategory([t]).get('dining'), 3000);
  assert.equal(friendsPart(t), 9000);
  assert.equal(owes('a', [t]), 3000);
  assert.equal(cardOwed(c, [t], cardStatements(c, [t], [], '2027-01-06')), 12000);
  assert.equal(computeMiles(c, [t]).byTxn.get(t.id).miles, computeMiles(c, [{ ...t, split: null }]).byTxn.get(t.id).miles);
});
test('leftover cents are yours, shares are weighted, and you can be left out', () => {
  const cents = (total, s) => shareOut(total, s).people.map((p) => p.cents);
  assert.deepEqual(cents(1000, { mode: 'equal', mine: 1, people: people('a', 'b') }), [333, 333]);
  assert.deepEqual(cents(1000, { mode: 'shares', mine: 1, people: [{ id: 'a', weight: 3 }, { id: 'b', weight: 1 }] }), [600, 200]);
  assert.deepEqual(cents(1000, { mode: 'equal', mine: 0, people: people('a', 'b') }), [500, 500]);
  assert.deepEqual(cents(1000, { mode: 'exact', people: [{ id: 'a', cents: 123 }] }), [123]);
});
test('repayments, write-offs, refunds and friends paying for you', () => {
  const list = [dinner()];
  list.push(txn(1000, { type: 'transfer', accountId: 'a', toId: 'bank', date: '2027-01-06' }));
  assert.equal(owes('a', list), 2000); assert.equal(flow(list).spent, 3000); assert.equal(flow(list).income, 0);
  list.push(txn(2000, { accountId: 'a', category: 'other', date: '2027-01-07' }));
  assert.equal(owes('a', list), 0); assert.equal(flow(list).spent, 5000);
  list.push(txn(1500, { accountId: 'a' }));
  assert.equal(owes('a', list), -1500);
  list.push(txn(1500, { type: 'transfer', accountId: 'bank', toId: 'a' }));
  assert.equal(owes('a', list), 0);
  const refund = { ...dinner(), type: 'refund' };
  assert.equal(owes('b', [dinner(), refund]), 0); assert.equal(flow([dinner(), refund]).spent, 0);
});
test('paying back clears the oldest item first', () => {
  const one = dinner(); const two = { ...dinner(), date: '2027-01-09' };
  const left = outstanding('a', [two, txn(3500, { type: 'transfer', accountId: 'a', toId: 'bank', date: '2027-01-10' }), one]);
  assert.deepEqual(left.map((i) => [i.t.id, i.cents]), [[two.id, 2500]]);
});
test('splits are checked, and version 2 backups still open', () => {
  const ok = (t) => validateState({ ...emptyState(), accounts: [{ id: 'a', name: 'Ben', kind: 'person', openingCents: 0, chaseOn: '2027-02-01', updatedAt: 5 }], txns: [t] });
  ok(dinner());
  const bad = (split, extra) => assert.throws(() => ok(txn(1000, { split, ...extra })), /transaction 1/);
  bad({ mode: 'exact', people: [{ id: 'a', cents: 1001 }] }); bad({ mode: 'exact', people: [{ id: 'a', cents: -1 }] });
  bad({ mode: 'exact', people: [{ id: 'a', cents: 1 }, { id: 'a', cents: 1 }] }); bad({ mode: 'exact', people: [] }, { type: 'income' });
  const v2 = { ...emptyState(), version: 2, txns: [txn(500)] };
  assert.equal(validateState(v2).version, 5); assert.deepEqual(validateState(v2).txns, v2.txns);
});
