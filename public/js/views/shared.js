import { h, iconButton } from '../ui.js';
import { model } from '../model.js';
import { money, plain, count } from '../domain/money.js';
import { flow, moved } from '../domain/ledger.js';
import { monthOf, addMonths, showMonthShort, showDay, dayHeading } from '../domain/dates.js';
import { friendsPart, personEffect } from '../domain/split.js';
import { wholeMiles, sumMiles } from '../domain/miles.js';
import { openTxn } from './txn-form.js';

/** The month being looked at, kept when moving between screens. */
export const period = { month: null, get value() { return (this.month ??= monthOf(model().today)); } };

const shortMonth = (ym) => `${showMonthShort(ym)} ${ym.slice(0, 4)}`;
export function monthNav(redraw, step = 1, text = shortMonth(period.value)) {
  const go = (n) => () => { period.month = addMonths(period.value, n * step); redraw(); };
  return h('div', { class: 'month-nav' }, iconButton('left', 'Earlier', go(-1), { 'data-key': 'earlier' }), h('h2', {}, text), iconButton('right', 'Later', go(1), { 'data-key': 'later' }));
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

/** Figures side by side under the header. */
export const totals = (items) => h('dl', { class: 'totals' }, items.map(([label, cents, tone, text]) => h('div', {}, h('dt', {}, label), h('dd', { class: `num ${cents ? tone || '' : ''}` }, text ?? plain(cents)))));
/** Income, expenses and what's left, with the miles earned by the same entries if you have cards. */
export const flowTotals = (txns, m) => {
  const f = flow(txns); const ids = new Set(txns.map((t) => t.id));
  return totals([['Income', f.income, 'in'], ['Expenses', f.spent, 'out'], ['Total', f.net], ...(m.cards.length ? [['Est. Miles', 0, '', count(m.cards.reduce((n, c) => n + sumMiles(c.earned, (id) => ids.has(id)), 0))]] : [])]);
};

export function title(t, m) {
  const friend = (id) => m.people.find((p) => p.id === id)?.name;
  if (t.type === 'transfer' && friend(t.accountId)) return `${friend(t.accountId)} paid you back`;
  if (t.type === 'transfer' && friend(t.toId)) return `You paid back ${friend(t.toId)}`;
  if (t.type === 'transfer') return `${m.cards.some((c) => c.id === t.toId) ? 'Payment to' : 'Transfer to'} ${m.name(t.toId)}`;
  if (t.type === 'adjustment') return 'Balance Adjustment';
  return t.merchant || (t.type === 'income' && !t.category ? 'Income' : m.book.name(t.category));
}
const KIND = { transfer: 'Transfer', adjustment: 'Adjusted', refund: 'Refund' };
/** The left column: the main category, then the subcategory. */
function kindOf(t, m) {
  if (t.type === 'transfer' || t.type === 'adjustment') return [KIND[t.type]];
  if (!t.category) return ['Income'];
  const c = m.book.get(t.category);
  return [...(c?.parentId ? [m.book.name(c.parentId)] : []), m.book.name(t.category), ...(t.type === 'refund' ? [KIND.refund] : [])];
}

/** One entry. With `forId`, the amount shows how it changed that account. Money in has a plus sign as well as its own colour. */
export function txnRow(t, m, forId) {
  const miles = m.cards.find((c) => c.id === t.accountId)?.earned.byTxn.get(t.id)?.miles;
  const isPerson = m.people.some((p) => p.id === forId);
  const change = forId ? (isPerson ? personEffect : moved)(forId, t) : null;
  const shared = friendsPart(t);
  const gain = forId ? change > 0 : t.type === 'income' || t.type === 'refund';
  const amount = forId ? change : t.amountCents - shared;
  const kind = kindOf(t, m); const account = t.accountId !== forId && m.name(t.accountId);
  // Without a shop name, the account or note moves up so the category isn't said twice.
  const nameless = !t.merchant && !['transfer', 'adjustment'].includes(t.type); const plainName = nameless && (account || t.note || ' ');
  return h('li', {}, h('button', { type: 'button', class: 'item entry', onclick: () => openTxn(t) },
    h('span', { class: 'kind' }, kind.map((x) => h('span', {}, x))),
    h('span', { class: 'grow' }, h('strong', {}, plainName || title(t, m)), !plainName && account && h('small', {}, account), forId && t.history && h('small', {}, 'History'), shared ? h('small', {}, forId ? 'Split' : `Your share of ${plain(t.amountCents)}`) : null),
    h('span', { class: 'right num' }, h('span', { class: gain ? 'in' : t.type === 'transfer' && !forId ? 'muted' : 'out' }, `${gain ? '+' : ''}${plain(amount)}`), miles ? h('small', {}, `Est. ${count(wholeMiles(miles))} miles`) : null)));
}

export const newestFirst = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt);

/** Entries grouped under a heading for each day, newest first. */
export function dayGroups(txns, m, { withMonth = false, forId } = {}) {
  const days = new Map();
  for (const t of [...txns].sort(newestFirst)) { if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); }
  return [...days].map(([d, list]) => {
    const f = flow(list);
    const near = dayHeading(d, m.today); const [weekday] = showDay(d).split(/[ ,]/);
    return h('section', { class: 'day' }, h('header', {}, h('h3', {}, h('span', { class: 'date num' }, String(Number(d.slice(8)))), ' ', h('span', { class: 'tag' }, weekday), ' ',
      h('small', {}, withMonth ? shortMonth(monthOf(d)) : near === showDay(d) ? '' : near)),
    !forId && h('span', { class: 'num in' }, f.income ? `+${plain(f.income)}` : ''), !forId && h('span', { class: 'num out' }, f.spent ? plain(f.spent) : '')),
    h('ul', { class: 'list' }, list.map((t) => txnRow(t, m, forId))));
  });
}
