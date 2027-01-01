import { h, iconButton } from '../ui.js';
import { model } from '../model.js';
import { money, count } from '../domain/money.js';
import { flow, effect } from '../domain/ledger.js';
import { monthOf, addMonths, showMonth, showWeekday } from '../domain/dates.js';
import { friendsPart, personEffect } from '../domain/split.js';
import { wholeMiles } from '../domain/miles.js';
import { openTxn } from './txn-form.js';

/** The month being looked at, kept when moving between screens. */
export const period = { month: null, get value() { return (this.month ??= monthOf(model().today)); } };

export function monthNav(redraw, step = 1, text = showMonth(period.value)) {
  const go = (n) => () => { period.month = addMonths(period.value, n * step); redraw(); };
  return h('div', { class: 'month-nav' }, iconButton('left', 'Earlier', go(-1), { 'data-key': 'earlier' }), h('h2', { 'aria-live': 'polite' }, text), iconButton('right', 'Later', go(1), { 'data-key': 'later' }));
}
/** Lets a sideways swipe move to the next or previous month. */
export function swipe(el, redraw, step = 1) {
  let x; let y;
  el.addEventListener('touchstart', (e) => { x = e.touches.length === 1 ? e.touches[0].clientX : null; y = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x == null) return;
    const dx = e.changedTouches[0].clientX - x; const dy = e.changedTouches[0].clientY - y;
    // Starting near the left edge is the iPhone's own back gesture.
    if (x > 30 && Math.abs(dx) > 70 && Math.abs(dy) < 40) { period.month = addMonths(period.value, dx < 0 ? step : -step); redraw(); }
  }, { passive: true });
  return el;
}

export const totals = (items) => h('dl', { class: 'totals' }, items.map(([label, cents, tone]) => h('div', {}, h('dt', {}, label), h('dd', { class: `num ${cents ? tone || '' : ''}` }, money(cents)))));
export const flowTotals = (txns) => { const f = flow(txns); return totals([['Income', f.income, 'in'], ['Expenses', f.spent, 'out'], ['Total', f.net]]); };

export function title(t, m) {
  const friend = (id) => m.people.find((p) => p.id === id)?.name;
  if (t.type === 'transfer' && friend(t.accountId)) return `${friend(t.accountId)} paid you back`;
  if (t.type === 'transfer' && friend(t.toId)) return `You paid back ${friend(t.toId)}`;
  if (t.type === 'transfer') return `${m.cards.some((c) => c.id === t.toId) ? 'Payment to' : 'Transfer to'} ${m.name(t.toId)}`;
  if (t.type === 'adjustment') return 'Balance adjustment';
  return t.merchant || (t.type === 'income' && !t.category ? 'Income' : m.book.name(t.category));
}
const KIND = { transfer: 'Transfer', adjustment: 'Adjusted', refund: 'Refund' };

/** One entry. With `forId`, the amount shows how it changed that account. */
export function txnRow(t, m, forId) {
  const miles = m.cards.find((c) => c.id === t.accountId)?.earned.byTxn.get(t.id)?.miles;
  const isPerson = m.people.some((p) => p.id === forId);
  const change = forId ? (isPerson ? personEffect : effect)(forId, t) : null;
  const shared = friendsPart(t);
  const tone = forId ? (change > 0 ? 'in' : 'out') : t.type === 'income' || t.type === 'refund' ? 'in' : t.type === 'expense' ? 'out' : '';
  const amount = forId ? change : t.amountCents - shared;
  const label = KIND[t.type] || (t.category ? m.book.name(t.category) : 'Income');
  return h('li', {}, h('button', { type: 'button', class: 'item entry', onclick: () => openTxn(t) },
    h('small', { class: 'cat' }, label),
    h('span', { class: 'grow' }, h('strong', {}, title(t, m)), h('small', {}, m.name(t.accountId)), shared ? h('small', {}, forId ? 'Split' : `Your share of ${money(t.amountCents)}`) : null),
    h('span', { class: 'right num' }, h('span', { class: tone }, `${t.type === 'refund' && !forId ? '+' : ''}${money(amount)}`), miles ? h('small', {}, `${count(wholeMiles(miles))} miles`) : null)));
}

export const newestFirst = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt);

/** Entries grouped under a heading for each day, newest first. */
export function dayGroups(txns, m, { withMonth = false, forId } = {}) {
  const days = new Map();
  for (const t of [...txns].sort(newestFirst)) { if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); }
  return [...days].map(([d, list]) => {
    const f = flow(list);
    return h('section', { class: 'day' }, h('header', {}, h('h3', {}, h('span', { class: 'date' }, String(Number(d.slice(8)))), h('span', { class: 'weekday' }, showWeekday(d)), (withMonth || d.slice(0, 7) !== period.value) && h('small', {}, showMonth(d.slice(0, 7)))),
      !forId && h('span', { class: 'num in' }, f.income ? money(f.income) : ''), !forId && h('span', { class: 'num out' }, f.spent ? money(f.spent) : '')),
    h('ul', { class: 'list' }, list.map((t) => txnRow(t, m, forId))));
  });
}
