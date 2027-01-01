import { h, sheet, field, input, moneyInput, select, button, empty, ask, attempt, toast, section } from '../ui.js';
import { model, store, newId } from '../model.js';
import { ACCOUNT_KINDS } from '../presets.js';
import { money, parseCents, centsInput } from '../domain/money.js';
import { monthOf } from '../domain/dates.js';
import { billsToPay, effect } from '../domain/ledger.js';
import { openTxn } from './txn-form.js';
import { openCard, statementList } from './cards.js';
import { personPage, personRow, openPerson } from './people.js';
import { billRow } from './bills.js';
import { period, monthNav, swipe, totals, dayGroups } from './shared.js';

export function accounts() {
  const m = model();
  if (!m.accounts.length && !m.cards.length) return empty('No accounts yet. Add your bank, cash and e-wallet balances.', button('Add account', () => openAccount(), 'primary'));
  const owedToMe = m.people.reduce((n, p) => n + Math.max(0, p.balance), 0); const iOwe = m.people.reduce((n, p) => n + Math.max(0, -p.balance), 0);
  const assets = m.accounts.filter((a) => a.kind !== 'loan').reduce((n, a) => n + a.balance, owedToMe);
  const debts = m.accounts.filter((a) => a.kind === 'loan').reduce((n, a) => n - a.balance, 0) + m.cards.reduce((n, c) => n + c.owed, iOwe);
  const bills = billsToPay(m.cards);
  const row = (a) => h('li', {}, h('a', { class: 'item', href: `#account/${encodeURIComponent(a.id)}` }, h('span', { class: 'grow' }, a.name), h('span', { class: `num ${a.balance < 0 ? 'out' : ''}` }, money(a.balance))));
  const groups = ACCOUNT_KINDS.map(([kind, name]) => ({ name, list: m.accounts.filter((a) => a.kind === kind) })).filter((g) => g.list.length);
  const cards = m.cards.map((c) => ({ c, payable: c.statements.filter((s) => !s.open).reduce((n, s) => n + s.remainingCents, 0) }));
  return [totals([['Assets', assets, 'in'], ['Liabilities', debts, 'out'], ['Total', assets - debts]]),
    bills.ready.length > 0 && section('Ready to pay', null, h('ul', { class: 'list' }, bills.ready.map((b) => billRow(b, m.today)))),
    h('div', { class: 'groups' }, m.people.length > 0 && h('section', { class: 'group' }, h('header', { class: 'between' }, h('h2', {}, 'Owed to me'), h('span', { class: 'num' }, money(owedToMe))), h('ul', { class: 'list' }, m.people.map(personRow))),
      groups.map((g) => h('section', { class: 'group' }, h('header', { class: 'between' }, h('h2', {}, g.name), h('span', { class: 'num' }, money(g.list.reduce((n, a) => n + a.balance, 0)))), h('ul', { class: 'list' }, g.list.map(row)))),
      cards.length > 0 && h('section', { class: 'group' }, h('header', { class: 'card-cols' }, h('h2', {}, 'Cards'), h('span', {}, 'To pay'), h('span', {}, 'Total owed')),
        h('ul', { class: 'list' }, cards.map(({ c, payable }) => h('li', {}, h('a', { class: 'item card-cols', href: `#account/${encodeURIComponent(c.id)}` }, h('span', {}, c.name), h('span', { class: `num ${payable ? 'out' : 'muted'}` }, money(payable)), h('span', { class: `num ${c.owed ? 'out' : 'muted'}` }, money(c.owed)))))))),
    h('div', { class: 'toolbar' }, button('Add account', () => openAccount()), button('Add card', () => openCard()), button('Add friend', () => openPerson()), m.accounts.length > 0 && button('Transfer', () => openTxn(null, { type: 'transfer' }))),
    bills.upcoming.length > 0 && section('Coming up', null, h('ul', { class: 'list' }, bills.upcoming.map((b) => billRow(b, m.today))))];
}

/** One account or card: its balance, and how each entry this month changed it. */
export function account(redraw, id) {
  const m = model();
  const friend = m.people.find((p) => p.id === id);
  if (friend) return personPage(friend);
  const card = m.cards.find((c) => c.id === id);
  const acc = card || m.accounts.find((a) => a.id === id);
  if (!acc) return { title: 'Accounts', back: 'accounts', body: empty('This account was deleted.') };
  const list = m.txns.filter((t) => monthOf(t.date) === period.value && (t.accountId === id || t.toId === id));
  const changes = list.map((t) => effect(id, t));
  const up = changes.filter((n) => n > 0).reduce((a, b) => a + b, 0); const down = -changes.filter((n) => n < 0).reduce((a, b) => a + b, 0);
  return { title: acc.name, back: 'accounts', body: [
    h('div', { class: 'between balance' }, h('div', {}, h('p', { class: 'muted' }, card || acc.kind === 'loan' ? 'Owed' : 'Balance'), h('p', { class: 'figure num' }, money(card ? card.owed : acc.kind === 'loan' ? -acc.balance : acc.balance))), button('Edit', () => (card ? openCard(card) : openAccount(acc)))),
    card && section('Statements', null, statementList(card)),
    swipe(h('div', { class: 'ledger' }, monthNav(redraw), totals(card ? [['Payments & refunds', up, 'in'], ['Purchases', down, 'out']] : [['Money in', up, 'in'], ['Money out', down, 'out'], ['Change', up - down]]),
      list.length ? dayGroups(list, m, { forId: id }) : h('p', { class: 'muted' }, 'Nothing recorded this month.')), redraw)] };
}

export function openAccount(a) {
  const name = input({ value: a?.name || '', maxlength: 60, placeholder: 'For example, DBS Multiplier' });
  let loan = a?.kind === 'loan';
  const kind = select(ACCOUNT_KINDS, a?.kind || 'bank', { onchange: () => {
    // The box shows what you owe on a loan, so flip it to keep the same real balance.
    const v = a && loan !== (kind.value === 'loan') && parseCents(balance.value, { allowNegative: true });
    if (v) balance.value = centsInput(-v);
    loan = kind.value === 'loan'; label();
  } });
  const balance = moneyInput({ value: a ? centsInput(loan ? -a.balance : a.balance) : '' });
  const balanceField = field('Current balance', balance, a && 'Changing this adds an adjustment, which isn’t counted as spending.');
  const label = () => { balanceField.querySelector('label').textContent = kind.value === 'loan' ? 'Amount you owe' : 'Current balance'; };
  label();
  sheet({ title: a ? 'Edit account' : 'Add account',
    body: [field('Name', name), field('Group', kind), balanceField],
    onSave() {
      if (!name.value.trim()) return 'Enter a name.';
      let v = balance.value.trim() ? parseCents(balance.value, { allowNegative: true }) : a ? null : 0;
      if (v == null) return 'Enter a balance, such as 2500.00.';
      if (kind.value === 'loan' && v) v = -v;
      const rec = { id: a?.id || newId(), name: name.value.trim(), kind: kind.value, openingCents: a ? a.openingCents : v };
      // Unchanged means no adjustment. Otherwise compare with the balance now, as entries may have been added since this opened.
      const now = a && v !== a.balance ? model().accounts.find((x) => x.id === a.id)?.balance ?? a.balance : v;
      const diff = a ? v - now : 0;
      if (diff) store.put('accounts', rec, 'txns', { id: newId(), type: 'adjustment', amountCents: diff, date: model().today, accountId: a.id, createdAt: Date.now() });
      else store.put('accounts', rec);
      toast(a ? 'Account updated' : 'Account added');
    },
    onDelete: a && (async () => { const ok = await ask(`Delete ${a.name}?`, 'Its balance disappears from your total. Its entries stay in your history and budget.', 'Delete account') && attempt(() => store.remove('accounts', a.id)); if (ok) location.hash = 'accounts'; return ok; }),
    deleteLabel: 'Delete account' });
}
