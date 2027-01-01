import test from 'node:test';
import assert from 'node:assert/strict';
import { accountBalance, cardOwed, cardStatements, effect, moved, flow, owedBefore } from '../public/js/domain/ledger.js';
import { emptyState, validateState } from '../public/js/backup.js';
import { card, txn } from './helpers.js';

const bank = { id: 'bank', name: 'Bank', kind: 'bank', openingCents: 100000, updatedAt: 1 };
const other = { ...bank, id: 'other', name: 'Other bank' };
const debit = { id: 'debit', name: 'Debit', kind: 'debit', openingCents: 0, bankId: 'bank', last4: '1234', updatedAt: 1 };
const buy = txn(2500, { accountId: 'debit', bankId: 'bank' });

test('a debit card purchase lowers its bank account once, and the card has no balance of its own', () => {
  assert.equal(accountBalance(bank, [buy]), 97500);
  assert.equal(accountBalance(debit, [buy]), 0);
  assert.equal([bank, debit].reduce((n, a) => n + accountBalance(a, [buy]), 0), 97500);
  assert.equal(accountBalance(bank, [buy, { ...buy, id: 'r', type: 'refund', amountCents: 500 }]), 98000);
  assert.equal(flow([buy]).spent, 2500);
  // Each page can still show what the entry did.
  assert.equal(moved('debit', buy), -2500); assert.equal(moved('bank', buy), -2500); assert.equal(moved('other', buy), 0);
});
test('linking the card to another bank leaves past balances alone', () => {
  const later = txn(1000, { accountId: 'debit', bankId: 'other' });
  assert.deepEqual([bank, other].map((a) => accountBalance(a, [buy, later])), [97500, 99000]);
});
test('imported debit card history changes nothing', () => {
  assert.equal(effect('bank', { ...buy, history: true }), 0);
});
test('debit cards are checked when loaded', () => {
  const load = (a, t = buy) => validateState({ ...emptyState(), accounts: [bank, a], txns: [t] });
  load(debit); load({ ...debit, bankId: null, last4: '' });
  assert.throws(() => load({ ...debit, last4: '12x' }), /account 2/);
  assert.throws(() => load(debit, { ...buy, bankId: 5 }), /transaction 1/);
});
test('an account that turns into a credit card owes the same in total', () => {
  const live = [txn(3000, { accountId: 'x' }), txn(500, { accountId: 'x', type: 'refund' }), txn(1000, { type: 'transfer', accountId: 'bank', toId: 'x' }), txn(700, { accountId: 'x', type: 'adjustment' }), txn(9900, { accountId: 'x', history: true })];
  const a = { id: 'x', openingCents: -20000 }; const balance = accountBalance(a, live); assert.equal(balance, -20800);
  const c = card('uob-pv', { id: 'x', openingOwedCents: owedBefore({ ...a, balance }, live) });
  assert.equal(cardOwed(c, live, cardStatements(c, live, [], '2027-01-10')), 20800);
});
