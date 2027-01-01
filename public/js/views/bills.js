import { h, bar } from '../ui.js';
import { money } from '../domain/money.js';
import { showDay, diffDays } from '../domain/dates.js';
import { openTxn, payPreset } from './txn-form.js';

const dueText = (days) => (days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} overdue` : days === 0 ? 'Due Today' : days === 1 ? 'Due Tomorrow' : `Due in ${days} days`);

/** The two dates people mix up, always shown together and labelled. */
export const billDates = (s) => h('dl', { class: 'dates' },
  h('div', {}, h('dt', {}, 'Statement Date'), h('dd', {}, showDay(s.closeDate))),
  h('div', {}, h('dt', {}, 'Payment Due'), h('dd', {}, showDay(s.dueDate))));

export const capBars = (card) => card.caps.map((c) => h('div', { class: 'cap' },
  h('div', { class: 'between' }, h('span', {}, c.name), h('span', { class: 'num' }, c.left ? `${money(c.left)} left` : 'Cap used')),
  bar(c.limitCents ? c.used / c.limitCents : 1, `${card.name}, ${c.name} cap used`, c.left ? '' : 'full')));

export function billRow({ card, statement: s }, today) {
  const days = diffDays(today, s.dueDate);
  const ready = s.status === 'ready' || s.status === 'overdue';
  const when = s.open ? 'Still adding up' : ready ? dueText(days) : `Pay on ${showDay(s.payDate)}`;
  return h('li', { class: 'item bill' }, h('span', { class: 'grow' }, h('strong', {}, card.name), h('small', { class: !s.open && days <= 3 ? 'warn' : '' }, when), billDates(s)),
    h('span', { class: 'right num' }, money(s.remainingCents)),
    h('button', { type: 'button', class: `btn small ${ready ? 'primary' : ''}`, 'aria-label': `${ready ? 'Pay' : 'Pay Early'}, ${card.name}`, onclick: () => openTxn(null, payPreset(card, s)) }, ready ? 'Pay' : 'Pay Early'));
}
