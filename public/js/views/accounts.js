import { h, sheet, field, input, moneyInput, select, button, empty, ask, attempt, toast, section } from '../ui.js';
import { model, store, newId } from '../model.js';
import { money, parseCents, centsInput } from '../domain/money.js';
import { openTxn } from './txn-form.js';
import { txnRow } from './expenses.js';

const KINDS = [['bank', 'Bank account'], ['cash', 'Cash'], ['ewallet', 'E-wallet']];

export function accounts() {
  const m = model();
  const add = button('Add account', () => openAccount(), m.accounts.length ? '' : 'primary');
  if (!m.accounts.length) return empty('No accounts yet. Add your bank, cash and e-wallet balances.', add);
  const recent = m.txns.filter((t) => ['income', 'transfer', 'adjustment'].includes(t.type)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt)).slice(0, 10);
  return [h('div', { class: 'toolbar' }, add, button('Add income', () => openTxn(null, { type: 'income' })), button('Transfer', () => openTxn(null, { type: 'transfer' }))),
    h('p', { class: 'figure num' }, money(m.accounts.reduce((n, a) => n + a.balance, 0))), h('p', { class: 'muted' }, 'Total in accounts'),
    h('ul', { class: 'list' }, m.accounts.map((a) => h('li', { class: 'item' }, h('span', { class: 'grow' }, h('strong', {}, a.name), h('small', {}, KINDS.find(([k]) => k === a.kind)[1])),
      h('span', { class: `num ${a.balance < 0 ? 'warn' : ''}` }, money(a.balance)), button('Edit', () => openAccount(a), 'small')))),
    recent.length > 0 && section('Income, transfers and adjustments', null, h('ul', { class: 'list' }, recent.map((t) => txnRow(t, m))))];
}

export function openAccount(a) {
  const name = input({ value: a?.name || '', maxlength: 60, placeholder: 'For example, DBS Multiplier' });
  const kind = select(KINDS, a?.kind || 'bank');
  const balance = moneyInput({ value: a ? centsInput(a.balance) : '' });
  sheet({ title: a ? 'Edit account' : 'Add account',
    body: [field('Name', name), field('Type', kind), field('Current balance', balance, a && 'Changing this adds an adjustment, which isn’t counted as spending.')],
    onSave() {
      if (!name.value.trim()) return 'Enter a name.';
      const v = balance.value.trim() ? parseCents(balance.value, { allowNegative: true }) : a ? null : 0;
      if (v == null) return 'Enter a balance, such as 2500.00.';
      const rec = { id: a?.id || newId(), name: name.value.trim(), kind: kind.value, openingCents: a ? a.openingCents : v };
      const diff = a ? v - a.balance : 0;
      if (diff) store.put('accounts', rec, 'txns', { id: newId(), type: 'adjustment', amountCents: diff, date: model().today, accountId: a.id, createdAt: Date.now() });
      else store.put('accounts', rec);
      toast(a ? 'Account updated' : 'Account added');
    },
    onDelete: a && (async () => await ask(`Delete ${a.name}?`, 'Its balance disappears from your total. Its entries stay in your history and budget.', 'Delete account') && attempt(() => store.remove('accounts', a.id))),
    deleteLabel: 'Delete account' });
}
