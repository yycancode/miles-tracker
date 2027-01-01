import { h, section, bar, button, empty } from '../ui.js';
import { model, store } from '../model.js';
import { money, count } from '../domain/money.js';
import { monthOf, showMonth, showDay, diffDays } from '../domain/dates.js';
import { monthSpend, billsToPay } from '../domain/ledger.js';
import { backupDue } from '../store.js';
import { openTxn, payPreset } from './txn-form.js';
import { openCard } from './cards.js';
import { openAccount } from './accounts.js';
import { exportBackup } from './settings.js';

const dueText = (days) => (days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} overdue` : days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due in ${days} days`);

/** The two dates people mix up, always shown together and labelled. */
export const billDates = (s) => h('dl', { class: 'dates' },
  h('div', {}, h('dt', {}, 'Statement date'), h('dd', {}, showDay(s.closeDate))),
  h('div', {}, h('dt', {}, 'Payment due'), h('dd', {}, showDay(s.dueDate))));

export const capBars = (card) => card.caps.map((c) => h('div', { class: 'cap' },
  h('div', { class: 'between' }, h('span', {}, c.name), h('span', { class: 'num' }, c.left ? `${money(c.left)} left` : 'Cap used')),
  bar(c.limitCents ? c.used / c.limitCents : 1, `${card.name}, ${c.name} cap used`, c.left ? '' : 'full')));

function billRow({ card, statement: s }, today) {
  const days = diffDays(today, s.dueDate);
  const ready = s.status === 'ready' || s.status === 'overdue';
  const when = s.open ? 'Still adding up' : ready ? dueText(days) : `Pay on ${showDay(s.payDate)}`;
  return h('li', { class: 'item bill' }, h('span', { class: 'grow' }, h('strong', {}, card.name), h('small', { class: !s.open && days <= 3 ? 'warn' : '' }, when), billDates(s)),
    h('span', { class: 'right num' }, money(s.remainingCents)),
    h('button', { type: 'button', class: `btn small ${ready ? 'primary' : ''}`, 'aria-label': `${ready ? 'Pay' : 'Pay early'}, ${card.name}`, onclick: () => openTxn(null, payPreset(card, s)) }, ready ? 'Pay' : 'Pay early'));
}

export function home() {
  const m = model();
  if (!m.accounts.length && !m.cards.length) {
    return [h('div', { class: 'welcome' }, h('h2', {}, 'Start with a card or an account'),
      h('p', {}, 'Cards track miles, caps and due dates. Accounts track your bank, cash and e-wallet balances.'),
      h('div', { class: 'row' }, button('Add card', () => openCard(), 'primary'), button('Add account', () => openAccount())),
      h('p', { class: 'hint' }, 'On iPhone or iPad, add this app to your Home Screen before entering anything. Data is saved only on this device. To bring data from another device, import a backup in Settings.'))];
  }
  const month = monthOf(m.today);
  const spend = monthSpend(m.txns, month);
  const limit = m.budgets.find((b) => b.category === '_total')?.limitCents;
  const bills = billsToPay(m.cards);
  const capped = m.cards.filter((c) => c.caps.length);
  return [
    backupDue(store.state, store.meta) && h('div', { class: 'notice' }, h('p', {}, 'You have entries that haven’t been backed up for over a week.'), button('Back up', exportBackup, 'primary')),
    h('div', { class: 'hero' }, h('p', {}, 'Estimated miles'), h('p', { class: 'big num' }, count(m.cards.reduce((n, c) => n + c.miles, 0))),
      h('dl', {}, h('div', {}, h('dt', {}, 'In accounts'), h('dd', { class: 'num' }, money(m.accounts.reduce((n, a) => n + a.balance, 0)))),
        h('div', {}, h('dt', {}, 'Owed on cards'), h('dd', { class: 'num' }, money(m.cards.reduce((n, c) => n + c.owed, 0)))))),
    h('div', { class: 'grid' },
      section('Ready to pay', null, bills.ready.length ? h('ul', { class: 'list' }, bills.ready.map((b) => billRow(b, m.today))) : h('p', { class: 'muted' }, 'Nothing to pay right now.'),
        bills.upcoming.length > 0 && [h('h3', { class: 'sub' }, 'Coming up'), h('ul', { class: 'list' }, bills.upcoming.map((b) => billRow(b, m.today)))]),
      section(`Spent in ${showMonth(month)}`, h('a', { href: '#budget' }, 'Budget'),
        h('p', { class: 'figure num' }, money(spend.total)),
        limit ? [bar(spend.total / limit, 'Monthly budget used', spend.total > limit ? 'over' : ''), h('p', { class: 'muted' }, spend.total > limit ? `${money(spend.total - limit)} over your ${money(limit)} budget` : `${money(limit - spend.total)} left of ${money(limit)}`)]
          : h('p', { class: 'muted' }, 'No monthly budget set.'))),
    capped.length > 0 && section('Bonus spend left', h('a', { href: '#cards' }, 'Cards'), h('div', { class: 'grid' }, capped.map((c) => h('div', { class: 'panel' }, h('h3', {}, c.name), capBars(c))))),
    !m.txns.length && empty('No expenses yet.', button('Add your first expense', () => openTxn(), 'primary')),
  ];
}
