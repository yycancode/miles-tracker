import test from 'node:test';
import assert from 'node:assert/strict';
import { closeFor, cycleStart, dueDate, payDate } from '../public/js/domain/cycles.js';
import { accountBalance, billsToPay, byAccount, cardStatements, cardOwed, monthSpend, statementId, worth } from '../public/js/domain/ledger.js';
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
  assert.deepEqual([jan.status, jan.remainingCents, jan.dueDate], ['upcoming', 30000, '2027-02-05']);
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

test('the pay-on day: statement date, due date, or a chosen day', () => {
  const on = (close, due, payOn, payDay) => payDate(close, due, { payOn, payDay });
  assert.equal(on('2027-01-11', '2027-02-05', 'statement'), '2027-01-11');
  assert.equal(on('2027-01-11', '2027-02-05', 'due'), '2027-02-05');
  assert.equal(on('2027-01-11', '2027-02-05', undefined), '2027-02-05');
  assert.equal(on('2027-01-11', '2027-02-05', 'custom', 25), '2027-01-25');
  assert.equal(on('2027-01-11', '2027-02-05', 'custom', 11), '2027-01-11');
  assert.equal(on('2027-01-11', '2027-02-05', 'custom', 1), '2027-02-01');
  assert.equal(on('2027-01-11', '2027-02-05', 'custom', 8), '2027-02-05'); // would be after the due date
  assert.equal(on('2027-02-11', '2027-03-08', 'custom', 31), '2027-02-28'); // short month
});
test('a bill can be paid before, on and after the statement date', () => {
  const at = (payOn, today) => cardStatements(card('uob-pv', { payOn }), [txn(30000)], [], today).find((s) => s.closeDate === '2027-01-11').status;
  assert.deepEqual(['2027-01-10', '2027-01-11', '2027-01-12', '2027-02-05', '2027-02-06'].map((d) => at('statement', d)), ['open', 'ready', 'ready', 'ready', 'overdue']);
  assert.deepEqual(['2027-01-10', '2027-01-11', '2027-02-04', '2027-02-05', '2027-02-06'].map((d) => at('due', d)), ['open', 'upcoming', 'upcoming', 'ready', 'overdue']);
});
test('purchases after an early payment are left to pay on the same bill', () => {
  const c = card('uob-pv', { payOn: 'statement' }); const id = statementId('c1', '2027-01-11');
  const list = [txn(30000), txn(30000, { type: 'transfer', accountId: 'a1', toId: 'c1', statementId: id }), txn(4500, { date: '2027-01-11' })];
  const s = cardStatements(c, list, [], '2027-01-11').find((x) => x.id === id);
  assert.deepEqual([s.status, s.paidCents, s.remainingCents], ['ready', 30000, 4500]);
});
test('bills are split into ready and coming up, soonest due first', () => {
  const make = (id, payOn, day) => { const c = card('uob-pv', { id, payOn, statementDay: day }); return { ...c, statements: cardStatements(c, [txn(1000, { accountId: id })], [], '2027-01-12') }; };
  const b = billsToPay([make('a', 'statement', 11), make('b', 'due', 8), make('c', 'statement', 20), make('d', 'statement', 6)]);
  assert.deepEqual(b.ready.map((x) => x.card.id), ['d', 'a']);
  assert.deepEqual(b.upcoming.map((x) => x.card.id), ['b', 'c']);
});
test('changing the statement day never double counts, hides or misplaces what you owe', () => {
  const pay = (cents, close) => txn(cents, { type: 'transfer', accountId: 'a', toId: 'c1', statementId: statementId('c1', close), date: '2027-01-15' });
  const rec = (billedCents) => ({ id: statementId('c1', '2027-01-11'), cardId: 'c1', closeDate: '2027-01-11', billedCents });
  const jan = txn(30000, { date: '2027-01-03' });
  const owed = (day, txns, recs) => { const c = card('uob-pv', { statementDay: day }); return cardOwed(c, txns, cardStatements(c, txns, recs, '2027-01-25')); };
  assert.equal(owed(5, [jan], [rec(30000)]), 30000);
  assert.equal(owed(20, [jan, txn(5000, { date: '2027-01-15' })], [rec(30000)]), 35000);
  for (const day of [5, 11, 20, 31]) assert.equal(owed(day, [jan], [rec(31000)]), 31000, `the bank's correction is kept on day ${day}`);
  const c = card('uob-pv', { statementDay: 5, dueValue: 10 });
  const s = cardStatements(c, [jan, txn(25000, { date: '2027-01-20' }), pay(30000, '2027-01-11')], [], '2027-01-25');
  assert.deepEqual(s.map((x) => [x.closeDate, x.remainingCents]), [['2027-02-05', 25000], ['2027-01-05', 0]]);
});
test('a billed amount remembers its statement day, so month ends stay exact', () => {
  // Day 31 closed on 28 Feb and covered all of February. Day 28 would have covered 29 January onwards.
  const list = [txn(10000, { date: '2027-01-30' }), txn(20000, { date: '2027-02-10' })];
  const rec = { id: statementId('c1', '2027-02-28'), cardId: 'c1', closeDate: '2027-02-28', billedCents: 21000, statementDay: 31 };
  for (const day of [31, 28, 15]) { const c = card('uob-pv', { statementDay: day }); assert.equal(cardOwed(c, list, cardStatements(c, list, [rec], '2027-03-20')), 31000, `day ${day}`); }
});

test('spending adds up by the card or account used, as your own share', () => {
  const t = (accountId, type, amountCents, more) => ({ accountId, type, amountCents, ...more });
  const list = [t('a', 'expense', 1000), t('a', 'refund', 300), t('b', 'expense', 900, { split: { people: [{ id: 'x', cents: 400 }] } }), t('b', 'income', 5000), t('b', 'transfer', 700, { toId: 'a' })];
  assert.deepEqual([...byAccount(list, 'expense')], [['a', 700], ['b', 500]]); assert.deepEqual([...byAccount(list, 'income')], [['b', 5000]]);
});
test('assets and liabilities leave out what you turned off', () => {
  const accounts = [{ kind: 'bank', balance: 50000 }, { kind: 'cpf', balance: 90000, uncounted: true }, { kind: 'loan', balance: -7000 }, { kind: 'loan', balance: -80000, uncounted: true }];
  const cards = [{ owed: 1200 }, { owed: 3000, uncounted: true }];
  const people = [{ balance: 400 }, { balance: -250 }, { balance: 900, uncounted: true }];
  assert.deepEqual(worth({ accounts, cards, people }), { assets: 50400, debts: 8450 });
});
