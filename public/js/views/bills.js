import { h, bar } from '../ui.js';
import { money } from '../domain/money.js';
import { showDay, diffDays } from '../domain/dates.js';

const inDays = (days) => (days < 0 ? `overdue by ${-days} ${days === -1 ? 'day' : 'days'}` : days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);
/** Short days drop the comma, so they can sit inside a sentence. */
export const day = (d) => showDay(d).replace(',', '');
export const dueText = (s, today) => `Due ${day(s.dueDate)}, ${inDays(diffDays(today, s.dueDate))}`;
/** Closed statements that still need paying, soonest first. */
export const unpaid = (c) => c.statements.filter((s) => !s.open && s.remainingCents > 0).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));

/** The two dates people mix up, always shown together and labelled. */
export const billDates = (s) => h('dl', { class: 'dates' },
  h('div', {}, h('dt', {}, 'Statement Date'), h('dd', {}, day(s.closeDate))),
  h('div', {}, h('dt', {}, 'Payment Due'), h('dd', {}, day(s.dueDate))));

export const capBars = (card) => card.caps.map((c) => h('div', { class: 'cap' },
  h('div', { class: 'between' }, h('strong', {}, c.name), h('span', { class: 'num' }, c.left ? `${money(c.left)} left` : 'Cap used')),
  bar(c.limitCents ? c.used / c.limitCents : 1, `${card.name}, ${c.name} cap used`, c.left ? '' : 'full')));
