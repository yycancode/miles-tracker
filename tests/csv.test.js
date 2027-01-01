import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTable, findColumns, dateOrder, readEntries, toCsv, entryRows, sameName } from '../public/js/domain/csv.js';
import { cardStatements, cardOwed, accountBalance, effect, flow, byCategory } from '../public/js/domain/ledger.js';
import { computeMiles, capStatus, sumMiles } from '../public/js/domain/miles.js';
import { validateState, emptyState } from '../public/js/backup.js';
import { card, txn } from './helpers.js';

const HEAD = 'Date,Account,Category,Subcategory,Note,Amount,Income/Expense,Description';
const read = (text, order) => { const t = parseTable(text); const c = findColumns(t); return readEntries(t, c, order ?? dateOrder(t, c) ?? 'mdy'); };

test('tables: quotes, commas, line breaks, tabs, semicolons and a byte order mark', () => {
  assert.deepEqual(parseTable('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n\r\n'), [['a', 'b'], ['x, "y"\nz', '2']]);
  assert.deepEqual(parseTable('a\tb, c\n1\t2'), [['a', 'b, c'], ['1', '2']]);
  assert.deepEqual(parseTable('a;b\n"1;2";3'), [['a', 'b'], ['1;2', '3']]);
});

test('columns are found by heading, in any order, below a title row', () => {
  const c = findColumns([['My export'], ['Income/Expense', 'Period', 'Accounts', 'Category', 'Subcategory', 'Note', 'SGD', 'Description', 'Amount', 'Currency', 'Accounts'], []]);
  assert.deepEqual([c.row, c.type, c.date, c.account, c.category, c.sub, c.note, c.amount, c.description, c.currency], [1, 0, 1, 2, 3, 4, 5, 6, 7, -1]);
  const plain = findColumns([HEAD.split(',')]);
  assert.deepEqual([plain.date, plain.amount, plain.currency], [0, 5, -1]);
  assert.equal(findColumns([['When', 'How much']]).date, -1);
});

test('dates: day-first, month-first, Excel numbers, words, and a question when it could be either', () => {
  const order = (...d) => { const t = [HEAD.split(','), ...d.map((x) => [x])]; return dateOrder(t, findColumns(t)); };
  assert.equal(order('01/02/2026', '13/02/2026'), 'dmy'); assert.equal(order('01/02/2026', '02/13/2026'), 'mdy');
  assert.equal(order('01/02/2026'), null); assert.equal(order('2026-02-01'), 'any');
  const day = (d, o) => read(`${HEAD}\n"${d}",Cash,Food,,x,1,Exp.,`, o).entries[0]?.date;
  assert.equal(day('01/02/2026', 'dmy'), '2026-02-01'); assert.equal(day('01/02/2026 23:15:11', 'mdy'), '2026-01-02');
  assert.equal(day('46023'), '2026-01-01'); assert.equal(day('46023.75'), '2026-01-01'); assert.equal(day('2026-1-5 08:00'), '2026-01-05');
  assert.equal(day('5 Jan 2026'), '2026-01-05'); assert.equal(day('Jan 5, 2026'), '2026-01-05'); assert.equal(day('5/1/26', 'dmy'), '2026-01-05');
  assert.equal(day('31/02/2026', 'dmy'), undefined);
});

test('entries: income, spending, refunds, and transfers in one row or two', () => {
  const { entries, problems } = read(`${HEAD}
01/15/2026,DBS,Salary,,Pay,"5,200.00",Income,January
01/16/2026,UOB Card,🍜 Food,Lunch,Ya Kun,S$6.40,Exp.,kaya toast
01/17/2026,UOB Card,🍜 Food,,Ya Kun,-6.40,Exp.,
01/18/2026,DBS,UOB Card,,Bill,100,Transfer-Out,
01/18/2026,UOB Card,DBS,,Bill,100,Transfer-In,
01/19/2026,Cash,DBS,,ATM,50,Transfer-In,`);
  assert.deepEqual(problems, []);
  assert.deepEqual(entries.map((e) => [e.type, e.cents, e.account, e.to, e.category, e.sub, e.merchant, e.note]), [
    ['income', 520000, 'DBS', null, 'Salary', '', 'Pay', 'January'], ['expense', 640, 'UOB Card', null, '🍜 Food', 'Lunch', 'Ya Kun', 'kaya toast'], ['refund', 640, 'UOB Card', null, '🍜 Food', '', 'Ya Kun', ''],
    ['transfer', 10000, 'DBS', 'UOB Card', '', '', 'Bill', ''], ['transfer', 5000, 'DBS', 'Cash', '', '', 'ATM', '']]);
  // Two identical entries on one day are both kept, and ids don't depend on the other rows.
  const twice = read(`${HEAD}\n01/16/2026,Cash,Food,,Kopi,1.60,Exp.,\n01/16/2026,Cash,Food,,Kopi,1.60,Exp.,`).entries;
  assert.notEqual(twice[0].id, twice[1].id);
  assert.equal(read(`${HEAD}\n01/20/2026,Cash,Food,,Tea,2,Exp.,\n01/16/2026,Cash,Food,,Kopi,1.60,Exp.,`).entries[1].id, twice[0].id);
});

test('rows that can’t be used are listed with a reason, and nothing is guessed', () => {
  const { entries, problems } = read(`${HEAD},Currency
13/45/2026,Cash,Food,,a,1,Exp.,,SGD
01/16/2026,Cash,Food,,b,abc,Exp.,,SGD
01/16/2026,Cash,Food,,c,0,Exp.,,SGD
01/16/2026,,Food,,d,1,Exp.,,SGD
01/16/2026,Cash,Food,,e,1,Modified Bal.,,SGD
01/16/2026,Cash,Food,,f,1000,Exp.,,JPY
01/16/2026,Cash,,,g,1,Transfer-Out,,SGD
01/16/2026,Cash,Food,,h,1,Exp.,,SGD`);
  assert.equal(entries.length, 1); assert.deepEqual(problems.map((p) => p.row), [2, 3, 4, 5, 6, 7, 8]);
  assert.match(problems[5].why, /JPY/);
  // A main currency that isn't Singapore dollars is refused outright.
  const t = [['Date', 'Account', 'Category', 'PHP', 'Income/Expense'], ['2026-01-01', 'Cash', 'Food', '5', 'Exp.']];
  assert.match(readEntries(t, findColumns(t), 'any').problems[0].why, /PHP/);
  // Spreadsheet numbers can carry tiny errors.
  const x = [HEAD.split(','), ['46023', 'Cash', 'Food', '', '', '12.300000000000001', 'Exp.', '']];
  assert.equal(readEntries(x, findColumns(x), 'any').entries[0].cents, 1230);
  // Dollars and cents with no type column: a minus sign means spending.
  assert.deepEqual(read('Date,Account,Category,Amount\n2026-01-01,Cash,Food,-5\n2026-01-01,Cash,Pay,9').entries.map((e) => e.type), ['expense', 'income']);
});

test('names match whatever their case, spacing or emoji', () => {
  assert.ok(sameName('🍜 Food ', 'food')); assert.ok(sameName('UOB  PRVI-Miles', 'uob prvi miles')); assert.ok(!sameName('🍜', '🚗')); assert.ok(sameName('食物', '食物')); assert.ok(!sameName('Food', 'Foods'));
});

test('export: safe from formulas, and reads back the same', () => {
  const rows = [['Date', 'Note'], ['2026-01-01', '=HYPERLINK("x")'], ['2026-01-02', 'a, "b"\nc'], ['2026-01-03', "'quoted"], ['2026-01-04', '-5 off']];
  const text = toCsv(rows);
  assert.match(text, /'=HYPERLINK/); assert.match(text, /'-5 off/);
  assert.deepEqual(parseTable(text), rows);
});

test('imported history changes spending, and nothing else', () => {
  const c = card('uob-pv', { openingOwedCents: 5000, openingMiles: 100 }); const bank = { id: 'b', openingCents: 100000 };
  const now = [txn(60000), txn(5000, { type: 'transfer', accountId: 'b', toId: 'c1', category: undefined })];
  const old = [txn(9999, { history: true, date: '2026-12-20' }), txn(700, { history: true, type: 'refund' }), txn(4000, { history: true, type: 'transfer', accountId: 'b', toId: 'c1', category: undefined }), txn(120000, { history: true, type: 'income', accountId: 'b', category: 'salary' })];
  const see = (txns) => { const st = cardStatements(c, txns, [], '2027-01-10'); const e = computeMiles(c, txns); return JSON.stringify([st, cardOwed(c, txns, st), accountBalance(bank, txns), sumMiles(e), capStatus(c, e, '2027-01-10')]); };
  assert.equal(see([...now, ...old]), see(now));
  assert.equal(effect('b', old[3]), 0);
  assert.deepEqual(flow([...now, ...old]), { income: 120000, spent: 60000 + 9999 - 700, net: 120000 - 69299 });
  assert.equal(byCategory([...now, ...old]).get('dining'), 69299);
  const s = emptyState(); s.txns = old.map((t) => ({ ...t, category: t.category ?? null })); s.accounts = [{ id: 'z', name: 'Old', kind: 'bank', openingCents: 0, closed: true, updatedAt: 1 }];
  assert.equal(validateState(structuredClone(s)).txns.filter((t) => t.history).length, 4);
  assert.throws(() => validateState({ ...s, txns: [{ ...old[0], history: 'yes' }] }));
});

test('an exported month reads back with the same totals', () => {
  const m = { name: (id) => ({ c1: 'My card', b: 'Bank' })[id], book: { root: (id) => (id === 'kopi' ? 'dining' : id), name: (id) => ({ dining: 'Dining', kopi: 'Kopi', salary: 'Salary' })[id] }, people: [], cards: [] };
  const list = [txn(12000, { merchant: 'Dinner', split: { mode: 'equal', mine: 1, people: [{ id: 'p', cents: 8000, weight: 2 }] } }), txn(500, { category: 'kopi' }), txn(300, { type: 'refund' }), txn(90000, { type: 'income', accountId: 'b', category: 'salary' }), txn(7000, { type: 'transfer', accountId: 'b', toId: 'c1', category: undefined })];
  const t = parseTable(toCsv(entryRows(list, m))); const { entries, problems } = readEntries(t, findColumns(t), 'any');
  assert.deepEqual(problems, []);
  const back = entries.map((e) => ({ type: e.type, amountCents: e.cents }));
  assert.deepEqual(flow(back), flow(list));
  assert.ok(entries.some((e) => e.category === 'Dining' && e.sub === 'Kopi')); assert.ok(entries.some((e) => e.type === 'transfer' && e.to === 'My card'));
});
