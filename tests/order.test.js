import test from 'node:test';
import assert from 'node:assert/strict';
import { byOrder, groupOf, groups, moveGroup, moveItem } from '../public/js/domain/order.js';

const data = () => ({
  cards: [{ id: 'c1' }, { id: 'c2' }], debits: [{ id: 'd', kind: 'debit' }], people: [{ id: 'p', kind: 'person' }],
  accounts: [{ id: 'cash', kind: 'cash' }, { id: 'bank', kind: 'bank' }, { id: 'loan', kind: 'loan' }, { id: 'save', kind: 'savings' }],
});
const ids = (list) => list.map((g) => [g.name, ...g.items.map((x) => x.id)]);
/** Saves the numbers a move gives back. */
const apply = (m, order) => Object.fromEntries(Object.entries(m).map(([k, list]) => [k, list.map((x) => (order.has(x.id) ? { ...x, order: order.get(x.id) } : x))]));

test('accounts start in the usual order, and empty groups are left out', () => {
  assert.deepEqual(ids(groups(data())), [['Credit Cards', 'c1', 'c2'], ['Bank and Cash', 'bank', 'save', 'cash'], ['Loans', 'loan'], ['Debit Cards', 'd'], ['Friends', 'p']]);
});
test('moving an account or a whole group keeps everything else in place', () => {
  let m = data();
  m = apply(m, moveItem(groups(m), 1, 2, -1));
  assert.deepEqual(ids(groups(m)), [['Credit Cards', 'c1', 'c2'], ['Bank and Cash', 'bank', 'cash', 'save'], ['Loans', 'loan'], ['Debit Cards', 'd'], ['Friends', 'p']]);
  m = apply(m, moveGroup(groups(m), 1, -1));
  assert.deepEqual(ids(groups(m)).slice(0, 2), [['Bank and Cash', 'bank', 'cash', 'save'], ['Credit Cards', 'c1', 'c2']]);
  assert.deepEqual(byOrder(m.accounts).map((a) => a.id), ['bank', 'cash', 'save', 'loan']);
  // A new account goes last in its group, and doesn't move the group.
  m.accounts.unshift({ id: 'new', kind: 'bank' }); m.accounts.push({ id: 'cpf', kind: 'cpf' });
  assert.deepEqual(ids(groups(m)), [['Bank and Cash', 'bank', 'cash', 'save', 'new'], ['Credit Cards', 'c1', 'c2'], ['Loans', 'loan'], ['Debit Cards', 'd'], ['Friends', 'p'], ['Investments and CPF', 'cpf']]);
  assert.equal(byOrder(m.accounts).at(-2).id, 'new');
});
test('kinds that are listed together share a group', () => {
  assert.equal(groupOf('bank'), groupOf('ewallet')); assert.notEqual(groupOf('bank'), groupOf('loan')); assert.notEqual(groupOf('debit'), groupOf('person'));
});
