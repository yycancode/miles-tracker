import { h, icon, tile, miniCard, sheet, field, input, moneyInput, select, button, empty, ask, attempt, toast, section } from '../ui.js';
import { model, store, newId } from '../model.js';
import { ACCOUNT_KINDS, presetById } from '../presets.js';
import { kindLook } from '../icons.js';
import { money, parseCents, centsInput } from '../domain/money.js';
import { monthOf } from '../domain/dates.js';
import { billsToPay, effect } from '../domain/ledger.js';
import { openTxn } from './txn-form.js';
import { openCard, cardPage } from './cards.js';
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
  const link = (x, picture, detail, cents) => h('li', {}, h('a', { class: 'item', href: `#account/${encodeURIComponent(x.id)}` }, picture, h('span', { class: 'grow' }, x.name, detail), h('span', { class: 'num' }, money(cents)), icon('right')));
  const groups = ACCOUNT_KINDS.map(([kind, name]) => ({ kind, name, list: m.accounts.filter((a) => a.kind === kind) })).filter((g) => g.list.length);
  const group = (name, cents, rows) => h('section', { class: 'group' }, h('header', { class: 'between' }, h('h2', {}, name), h('span', { class: 'num' }, money(cents))), h('ul', { class: 'list' }, rows));
  /** What's late on a card, in red, or else what its closed statements still need. */
  const due = (c) => {
    const left = (ok) => c.statements.filter((s) => !s.open && ok(s)).reduce((n, s) => n + s.remainingCents, 0);
    const late = left((s) => s.status === 'overdue'); const n = late || left(() => true);
    return n > 0 && h('small', { class: late ? 'warn' : '' }, `${money(n)} ${late ? 'overdue' : 'to pay'}`);
  };
  return [h('div', { class: 'net' }, h('p', { class: 'muted' }, 'Net total'), h('p', { class: 'figure num' }, money(assets - debts)), h('dl', { class: 'pair' }, h('div', {}, h('dt', {}, 'You have'), h('dd', { class: 'num' }, money(assets))), h('div', {}, h('dt', {}, 'You owe'), h('dd', { class: 'num' }, money(debts))))),
    bills.ready.length > 0 && section('Ready to pay', null, h('ul', { class: 'list' }, bills.ready.map((b) => billRow(b, m.today)))),
    h('div', { class: 'groups' },
      m.cards.length > 0 && group('Cards, total owed', m.cards.reduce((n, c) => n + c.owed, 0), m.cards.map((c) => link(c, miniCard(presetById(c.presetId).color), due(c), c.owed))),
      groups.map((g) => group(g.name, g.list.reduce((n, a) => n + a.balance, 0), g.list.map((a) => link(a, tile(kindLook(g.kind)), null, a.balance)))),
      m.people.length > 0 && group('Owed to me', owedToMe, m.people.map(personRow))),
    bills.upcoming.length > 0 && section('Coming up', null, h('ul', { class: 'list' }, bills.upcoming.map((b) => billRow(b, m.today)))),
    h('div', { class: 'toolbar' }, m.accounts.length > 0 && button('Transfer', () => openTxn(null, { type: 'transfer' })), button('Add account', () => openAccount()), button('Add card', () => openCard()), button('Add friend', () => openPerson()))];
}

/** One account: its balance, and how each entry this month changed it. */
export function account(redraw, id) {
  const m = model();
  const friend = m.people.find((p) => p.id === id);
  if (friend) return personPage(friend);
  if (m.cards.some((c) => c.id === id)) return cardPage(redraw, id, 'accounts');
  const acc = m.accounts.find((a) => a.id === id);
  if (!acc) return { title: 'Accounts', back: 'accounts', body: empty('This account was deleted.') };
  const list = m.txns.filter((t) => monthOf(t.date) === period.value && (t.accountId === id || t.toId === id));
  const changes = list.map((t) => effect(id, t));
  const up = changes.filter((n) => n > 0).reduce((a, b) => a + b, 0); const down = -changes.filter((n) => n < 0).reduce((a, b) => a + b, 0);
  return { title: acc.name, back: 'accounts', actions: [button('Edit', () => openAccount(acc), 'quiet')], body: [
    h('div', { class: 'net' }, h('p', { class: 'muted' }, acc.kind === 'loan' ? 'Owed' : 'Balance'), h('p', { class: 'figure num' }, money(acc.kind === 'loan' ? -acc.balance : acc.balance))),
    swipe(h('div', { class: 'ledger' }, monthNav(redraw), totals([['Money in', up, 'in'], ['Money out', down, 'out'], ['Change', up - down]]),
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
