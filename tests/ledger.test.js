import test from 'node:test';
import assert from 'node:assert/strict';
import { closeFor, cycleStart, dueDate } from '../public/js/domain/cycles.js';
import { accountBalance, cardStatements, cardOwed, monthSpend, statementId } from '../public/js/domain/ledger.js';
import { today, isDate, addMonths } from '../public/js/domain/dates.js';
import { parseCents, money } from '../public/js/domain/money.js';
import { card, txn } from './helpers.js';

test('statement cycles at month end and in leap years', () => {
  assert.equal(closeFor('2027-02-10', 31), '2027-02-28');
  assert.equal(closeFor('2028-02-10', 31), '2028-02-29');
  assert.equal(closeFor('2027-03-01', 31), '2027-03-31');
  assert.equal(cycleStart('2027-03-31', 31), '2027-03-01');
  assert.equal(closeFor('2026-12-12', 11), '2027-01-11');
  assert.equal(dueDate('2027-01-11', { dueMode: 'days', dueValue: 25 }), '2027-02-05');
  assert.equal(dueDate('2027-01-11', { dueMode: 'fixed', dueValue: 5 }), '2027-02-05');
  assert.equal(dueDate('2027-01-11', { dueMode: 'fixed', dueValue: 28 }), '2027-01-28');
  assert.equal(addMonths('2027-01', -1), '2026-12');
});
test('dates and money', () => {
  assert.equal(today(new Date('2026-12-31T16:30:00Z')), '2027-01-01');
  assert.equal(isDate('2027-02-29'), false);
  assert.equal(parseCents('1,234.5'), 123450);
  assert.equal(parseCents('0.29'), 29);
  for (const bad of ['', '.', '1.234', 'abc', '-5', '1e3']) assert.equal(parseCents(bad), null);
  assert.equal(parseCents('-5', { allowNegative: true }), -500);
  assert.equal(money(-123456), '−S$1,234.56');
});
test('paying a bill clears it without counting as spending again', () => {
  const c = card('uob-pv'); const acc = { id: 'a1', openingCents: 100000 };
  const list = [txn(30000)];
  let s = cardStatements(c, list, [], '2027-01-20');
  const jan = s.find((x) => x.closeDate === '2027-01-11');
  assert.deepEqual([jan.status, jan.remainingCents, jan.dueDate], ['due', 30000, '2027-02-05']);
  list.push(txn(30000, { type: 'transfer', accountId: 'a1', toId: 'c1', statementId: jan.id, date: '2027-01-20' }));
  s = cardStatements(c, list, [], '2027-01-20');
  assert.equal(s.find((x) => x.id === jan.id).status, 'paid');
  assert.equal(cardOwed(c, list, s), 0);
  assert.equal(accountBalance(acc, list), 70000);
  assert.equal(monthSpend(list, '2027-01').total, 30000);
});
test('billed amount overrides the estimate and carries into the amount owed', () => {
  const c = card('uob-pv'); const list = [txn(30000)];
  const rec = { id: statementId('c1', '2027-01-11'), cardId: 'c1', closeDate: '2027-01-11', billedCents: 31000 };
  const s = cardStatements(c, list, [rec], '2027-03-01');
  assert.equal(s.find((x) => x.id === rec.id).status, 'overdue');
  assert.equal(cardOwed(c, list, s), 31000);
});
test('unlinked payments clear the oldest statement first', () => {
  const c = card('uob-pv', { openingOwedCents: 10000, openingDate: '2026-12-05' });
  const list = [txn(20000), txn(15000, { type: 'transfer', accountId: 'a1', toId: 'c1' })];
  const s = cardStatements(c, list, [], '2027-01-20').reverse();
  assert.deepEqual(s.slice(0, 2).map((x) => x.remainingCents), [0, 15000]);
});
test('changing the statement day keeps linked payments and billed amounts', () => {
  const c = card('uob-pv', { statementDay: 15 }); const old = statementId('c1', '2027-01-11');
  const s = cardStatements(c, [txn(5000), txn(5000, { type: 'transfer', accountId: 'a', toId: 'c1', statementId: old })], [], '2027-01-20');
  assert.equal(s.find((x) => x.closeDate === '2027-01-15').status, 'paid');
});
test('spending nets refunds and ignores income, transfers and adjustments', () => {
  const list = [txn(1000), txn(400, { type: 'refund' }), txn(9000, { type: 'income' }), txn(-50, { type: 'adjustment' }), txn(700, { type: 'transfer', toId: 'b' })];
  assert.equal(monthSpend(list, '2027-01').total, 600);
  assert.equal(accountBalance({ id: 'c1', openingCents: 0 }, list), -1000 + 400 + 9000 - 50 - 700);
});
