import test from 'node:test';
import assert from 'node:assert/strict';
import { groupNames, matchAll, buildImport, guessKind, guessPreset } from '../public/js/domain/import.js';
import { parseTable, findColumns, readEntries, withColumn } from '../public/js/domain/csv.js';
import { emptyState, validateState, mergeStates } from '../public/js/backup.js';
import { categoryBook, seedCategories } from '../public/js/domain/categories.js';
import { accountBalance, cardStatements, cardOwed, flow } from '../public/js/domain/ledger.js';
import { personEffect } from '../public/js/domain/split.js';

const FILE = `Date,Account,Category,Subcategory,Note,Amount,Income/Expense,Description
2026-01-20,DBS,🍜 Food,Lunch,Ya Kun,6.40,Exp.,
2026-01-19,DBS,Food,Supper,Prata,5.00,Exp.,late
2026-01-18,Old Bank,Hobbies,,Yarn,12.00,Exp.,
2026-01-17,DBS,Salary,,Pay,5000,Income,
2026-01-16,DBS,Old Bank,,,100,Transfer-Out,
2026-01-15,DBS,Groceries,,NTUC,40,Exp.,`;
const entriesOf = (text) => { const t = parseTable(text); return readEntries(t, findColumns(t), 'any').entries; };
const start = () => { const s = emptyState(); s.categories = seedCategories(); s.accounts = [{ id: 'dbs', name: 'dbs', kind: 'bank', openingCents: 50000, updatedAt: 5 }]; return s; };
const run = (state, text = FILE, picked = {}, options = {}) => {
  const entries = entriesOf(text); const names = groupNames(entries); const book = categoryBook(state.categories);
  const choices = matchAll(names, { accounts: [...state.cards, ...state.accounts].filter((a) => !a.deleted), book }, picked);
  return buildImport(entries, names, choices, state, { now: 1000, ...options });
};

test('accounts and categories match by name; the rest are added as new', () => {
  const r = run(start());
  const s = validateState(r.state); const book = categoryBook(s.categories);
  assert.deepEqual(s.accounts.map((a) => [a.name, !!a.closed]), [['dbs', false], ['Old Bank', false]]);
  const food = book.top('expense').find((c) => c.name === 'Food');
  assert.equal(food.milesType, 'dining');
  // "🍜 Food" and "Food" are one category, with both subcategories.
  assert.deepEqual(book.children(food.id).map((c) => c.name), ['Lunch', 'Supper']);
  assert.equal(book.top('expense').filter((c) => c.name === 'Groceries').length, 1);
  assert.equal(s.txns.find((t) => t.merchant === 'Pay').category, 'salary');
  assert.ok(s.txns.every((t) => t.history)); assert.equal(s.txns.length, 6);
  assert.equal(accountBalance(s.accounts[0], s.txns), 50000);
  assert.deepEqual(flow(r.added), { income: 500000, spent: 6340, net: 493660 });
});

test('choices: another category, a new account with its balance, and a subcategory as the match', () => {
  const s0 = start(); s0.categories.push({ id: 'snacks', name: 'Snacks', kind: 'expense', parentId: 'dining', order: 1, updatedAt: 1 });
  const s = run(s0, FILE, { accounts: { 'old bank': 'new' }, categories: { 'expense|food': 'snacks', 'expense|hobbies': 'entertainment' }, fresh: { 'old bank': { kind: 'cash', openingCents: 700 } } }).state;
  assert.deepEqual(s.accounts.filter((a) => a.name === 'Old Bank').map((a) => [a.kind, a.openingCents, !!a.closed]), [['cash', 700, false]]);
  assert.equal(s.txns.find((t) => t.merchant === 'Ya Kun').category, 'snacks');
  assert.equal(s.txns.find((t) => t.merchant === 'Yarn').category, 'entertainment');
  assert.equal(s.categories.length, s0.categories.length);
});

test('importing again adds nothing, and deleted entries stay deleted', () => {
  const one = run(start()).state;
  const two = run(one); assert.equal(two.added.length, 0); assert.equal(two.already, 6); assert.equal(two.state.accounts.length, one.accounts.length);
  const gone = structuredClone(one); gone.txns[0] = { id: gone.txns[0].id, deleted: true, updatedAt: 9 };
  assert.equal(run(gone).added.length, 0);
  // A later export with one more entry adds only that one.
  assert.deepEqual(run(one, `${FILE}\n2026-02-01,DBS,Food,,New,3,Exp.,`).added.map((t) => t.merchant), ['New']);
  // Two devices importing the same file end up with one copy of everything.
  const both = mergeStates(one, run(start()).state).state;
  assert.deepEqual([both.txns.length, both.accounts.length, both.categories.length], [one.txns.length, one.accounts.length, one.categories.length]);
});

test('entries you already typed in are held back unless you choose to include them', () => {
  const s = start(); const typed = { type: 'expense', accountId: 'dbs', category: 'dining', createdAt: 1, updatedAt: 1 };
  s.txns = [{ ...typed, id: 'a', amountCents: 640, date: '2026-01-20' }, { ...typed, id: 'b', amountCents: 1500, date: '2026-01-19', split: { mode: 'exact', people: [{ id: 'p', cents: 1000 }] } }];
  const r = run(s); assert.deepEqual(r.duplicates.map((t) => t.merchant), ['Ya Kun', 'Prata']); assert.equal(r.added.length, 4);
  assert.equal(run(s, FILE, {}, { includeDuplicates: true }).added.length, 6);
  // One typed entry holds back only one of two identical rows.
  assert.equal(run(s, `${FILE}\n2026-01-20,DBS,Food,Lunch,Another,6.40,Exp.,`).duplicates.length, 2);
});

test('a transfer whose two sides match one account is listed, not saved', () => {
  const r = run(start(), FILE, { accounts: { 'old bank': 'dbs' } });
  assert.equal(r.problems.length, 1); assert.match(r.problems[0].why, /same account/); assert.ok(r.added.every((t) => t.type !== 'transfer'));
});

test('imported history never changes what a friend owes', () => {
  assert.equal(personEffect('p', { type: 'transfer', accountId: 'p', toId: 'b', amountCents: 500, history: true }), 0);
});

test('an account can have any name', () => {
  const r = run(start(), 'Date,Account,Category,Amount,Income/Expense\n2026-01-01,Constructor,toString,5,Exp.');
  assert.deepEqual(r.state.accounts.filter((a) => a.id !== 'dbs').map((a) => a.name), ['Constructor']); validateState(r.state);
});

test('a column can be picked by hand', () => {
  const t = [['When', 'Wallet', 'PHP', 'SGD'], ['2026-01-01', 'Cash', '5', '4']]; let c = findColumns(t);
  for (const [k, i] of [['date', 0], ['account', 1], ['amount', 2]]) c = withColumn(c, t, k, i);
  assert.match(readEntries(t, c, 'any').problems[0].why, /PHP/);
  assert.equal(readEntries(t, withColumn(c, t, 'amount', 3), 'any').entries[0].cents, 400);
});

test('the type of account is guessed from its name', () => {
  for (const [name, kind] of [['Cash', 'cash'], ['Wallet', 'cash'], ['DBS Multiplier', 'bank'], ['OCBC 360 Savings', 'savings'], ['DBS Debit Card', 'debit'], ['UOB One Debit', 'debit'], ['UOB Preferred Visa', 'card'], ['Citi Rewards', 'card'], ['DBS Altitude', 'card'], ['Amex Platinum', 'card'], ['My credit card', 'card'],
    ['GrabPay', 'ewallet'], ['PayLah!', 'ewallet'], ['YouTrip', 'ewallet'], ['CPF OA', 'cpf'], ['Endowus', 'investment'], ['Car loan', 'loan'], ['Citibank', 'bank'], ['Mum', 'bank']]) assert.equal(guessKind(name), kind, name);
  for (const [name, id] of [['UOB Preferred Platinum Visa', 'uob-pv'], ['UOB PPV', 'uob-pv'], ['Citi Rewards', 'citi-rewards'], ["DBS Woman's World", 'dbs-wwmc'], ['HSBC Revolution', 'hsbc-revo'], ['PRVI Miles', 'uob-prvi'], ['DBS Altitude Visa', 'dbs-altitude'], ['Citi PremierMiles', 'citi-pm'], ['Maybank Horizon', 'custom']]) assert.equal(guessPreset(name), id, name);
});
const MIXED = `Date,Account,Category,Note,Amount,Income/Expense
2026-01-20,Citi Rewards,Food,Ya Kun,6.40,Exp.
2026-01-19,DBS Debit Card,Food,Prata,5.00,Exp.
2026-01-18,DBS Multiplier,Citi Rewards,,100,Transfer-Out
2026-01-17,Cash,Food,Kopi,2,Exp.`;
const CARD = { kind: 'card', presetId: 'citi-rewards', statementDay: 20, dueValue: 25, openingOwedCents: 8000 };
test('credit and debit cards are made from the file, and history leaves them alone', () => {
  const r = run(emptyState(), MIXED, { fresh: { 'citi rewards': CARD, 'dbs multiplier': { kind: 'bank', openingCents: 90000 } } }, { today: '2027-01-05' });
  const s = validateState(r.state); const [card] = s.cards; const by = (name) => s.accounts.find((a) => a.name === name);
  assert.deepEqual([card.name, card.presetId, card.statementDay, card.rules.pointName], ['Citi Rewards', 'citi-rewards', 20, 'ThankYou Points']);
  assert.deepEqual(['Cash', 'DBS Debit Card', 'DBS Multiplier'].map((n) => by(n).kind), ['cash', 'debit', 'bank']);
  // The only bank account whose name fits is suggested as where the debit card's money comes from.
  assert.equal(by('DBS Debit Card').bankId, by('DBS Multiplier').id);
  assert.equal(s.txns.find((t) => t.merchant === 'Ya Kun').accountId, card.id); assert.equal(s.txns.find((t) => t.type === 'transfer').toId, card.id);
  assert.equal(cardOwed(card, s.txns, cardStatements(card, s.txns, [], '2027-01-05')), 8000);
  assert.equal(accountBalance(by('DBS Multiplier'), s.txns), 90000);
  const again = run(s, MIXED, {}, { today: '2027-01-05' });
  assert.deepEqual([again.added.length, again.already, again.state.accounts.length, again.state.cards.length], [0, 4, s.accounts.length, 1]);
});
test('a renamed account or card is still recognised the next time', () => {
  const s = run(emptyState(), MIXED, { fresh: { 'citi rewards': CARD } }, { today: '2027-01-05' }).state;
  s.cards[0].name = 'My Citi'; s.accounts.find((a) => a.name === 'Cash').name = 'Purse';
  const r = run(s, `${MIXED}\n2026-02-01,Citi Rewards,Food,New,3,Exp.\n2026-02-01,Cash,Food,New,3,Exp.`, {}, { today: '2027-01-05' });
  assert.equal(r.added.length, 2); assert.deepEqual([r.state.accounts.length, r.state.cards.length], [s.accounts.length, 1]); validateState(r.state);
});
