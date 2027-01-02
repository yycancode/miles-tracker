import { h, icon, iconButton, tile, cardArt } from '../ui.js';
import { kindLook, categoryLook } from '../icons.js';
import { presetById } from '../presets.js';
import { model } from '../model.js';
import { money, count } from '../domain/money.js';
import { flow, moved } from '../domain/ledger.js';
import { monthOf, addMonths, showMonth, showMonthShort, showDay, dayHeading } from '../domain/dates.js';
import { friendsPart, personEffect } from '../domain/split.js';
import { wholeMiles, sumMiles } from '../domain/miles.js';
import { openTxn } from './txn-form.js';

/** The month being looked at, kept when moving between screens. */
export const period = { month: null, get value() { return (this.month ??= monthOf(model().today)); } };

/** The month in full, or its first letters where there's no room. */
const monthText = (ym) => {
  const [name, year] = showMonth(ym).split(' ');
  const short = showMonthShort(ym);
  return name.startsWith(short) ? [short, h('span', { class: 'long-month' }, name.slice(short.length)), ` ${year}`] : `${name} ${year}`;
};
export function monthNav(redraw, step = 1, text = monthText(period.value)) {
  const go = (n) => () => { period.month = addMonths(period.value, n * step); redraw(); };
  return h(
    'div',
    { class: 'month-nav' },
    h('h2', {}, text),
    h(
      'div',
      { class: 'arrows' },
      iconButton('left', 'Earlier', go(-1), { 'data-key': 'earlier' }),
      iconButton('right', 'Later', go(1), { 'data-key': 'later' })
    )
  );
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

/** What stands for an account in a list: the card's picture, or an icon. */
export function face(id, m, cls = 'thumb') {
  const c = m.cards.find((x) => x.id === id); if (c) return cardArt(presetById(c.presetId), cls);
  const kind = m.people.some((x) => x.id === id) ? 'person' : [...m.accounts, ...m.debits, ...m.closed].find((x) => x.id === id)?.kind;
  return h('span', { class: `slot ${cls}`, 'aria-hidden': 'true' }, icon(kindLook(kind)[0]));
}

/** Figures in pairs. As a `tall` list each has its own line, and as a `sum-up` the last one is the answer. */
export const totals = (items, as = '') => h(
  'dl',
  { class: `totals ${as}` },
  items.map(([label, cents, tone, text]) => h('div', {}, h('dt', {}, label), h('dd', { class: `num ${cents ? tone || '' : ''}` }, text ?? money(cents))))
);
/** The switch that keeps an account, card or friend out of Assets, Liabilities and Total. */
export function countSwitch(x) {
  const box = h('input', { type: 'checkbox', checked: !x?.uncounted });
  const el = h('label', { class: 'switch' }, h('span', {}, 'Count in Totals', h('small', {}, 'Adds to Assets or Liabilities on Accounts')), box);
  return { el, off: () => !box.checked };
}
/** In a list the grey amount says so. Screen readers need the words. */
export const leftOut = (x) => x.uncounted && h('span', { class: 'sr' }, 'Not in totals');
/** Blue for what you have, red for what you owe, and grey for what's left out of the totals. */
export const worthTone = (x, cents) => (x.uncounted ? 'muted' : cents > 0 ? 'in' : cents < 0 ? 'out' : '');
export const leftOutNote = (x) => x.uncounted && h('p', { class: 'muted' }, 'Not counted in your totals.');
/** Income, expenses and what's left, with the miles earned by the same entries if you have cards. */
export const flowTotals = (txns, m) => {
  const f = flow(txns); const ids = new Set(txns.map((t) => t.id));
  return totals([
    ['Income', f.income, 'in'],
    ['Expenses', f.spent, 'out'],
    ['Total', f.net],
    ...(m.cards.length ? [['Est. Miles', 0, '', count(m.cards.reduce((n, c) => n + sumMiles(c.earned, (id) => ids.has(id)), 0))]] : [])
  ]);
};

export function title(t, m) {
  const friend = (id) => m.people.find((p) => p.id === id)?.name;
  if (t.type === 'transfer' && friend(t.accountId)) return `${friend(t.accountId)} paid you back`;
  if (t.type === 'transfer' && friend(t.toId)) return `You paid back ${friend(t.toId)}`;
  if (t.type === 'transfer') return `${m.cards.some((c) => c.id === t.toId) ? 'Payment to' : 'Transfer to'} ${m.name(t.toId)}`;
  if (t.type === 'adjustment') return 'Balance Adjustment';
  return t.merchant || (t.type === 'income' && !t.category ? 'Income' : m.book.name(t.category));
}
/** The small line under an entry's name: its category, then the card or account, leaving out what's already said. */
function detail(t, m, forId) {
  const account = t.accountId !== forId && m.name(t.accountId);
  if (t.type === 'transfer') return [account && `From ${account}`];
  if (t.type === 'adjustment') return [account];
  const category = t.category && m.book.name(t.category);
  return [category !== title(t, m) && category, t.type === 'refund' && 'Refund', account];
}

/** One entry. With `forId`, the amount shows how it changed that account. Money in has a plus sign as well as its own colour. In the full list, moving your own money is neither, so it's grey. */
function txnRow(t, m, forId) {
  const miles = m.cards.find((c) => c.id === t.accountId)?.earned.byTxn.get(t.id)?.miles;
  const isPerson = m.people.some((p) => p.id === forId);
  const change = forId ? (isPerson ? personEffect : moved)(forId, t) : null;
  const shared = friendsPart(t);
  const gain = forId ? change > 0 : t.type === 'income' || t.type === 'refund';
  const amount = forId ? change : t.amountCents - shared;
  const neither = forId ? !change : t.type === 'transfer' || t.type === 'adjustment';
  const small = detail(t, m, forId).filter(Boolean).join(', ');
  // On an account's own page its picture would be the same on every line, so the category is shown instead.
  const picture = t.type === 'transfer' ? h('span', { class: `slot ${forId ? '' : 'thumb'}`, 'aria-hidden': 'true' }, icon('transfer')) : !forId ? face(t.accountId, m) : t.category ? tile(categoryLook(t.category, m.book)) : h(
    'span',
    { class: 'slot', 'aria-hidden': 'true' },
    icon(t.type === 'income' ? 'incoming' : 'adjust')
  );
  return h('li', {}, h('button', { type: 'button', class: 'item entry', onclick: () => openTxn(t) }, picture,
    h(
      'span',
      { class: 'grow' },
      h('strong', {}, title(t, m)),
      small && h('small', {}, small),
      forId && t.history && h('small', {}, 'History'),
      shared ? h('small', {}, forId ? 'Split' : `Your share of ${money(t.amountCents)}`) : null
    ),
    h(
      'span',
      { class: 'right num' },
      h('span', { class: neither ? 'muted' : gain ? 'in' : 'out' }, `${gain ? '+' : ''}${money(amount)}`),
      miles ? h('small', {}, `Est. ${count(wholeMiles(miles))} miles`) : null
    )));
}

export const newestFirst = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt);

/** Entries grouped under a heading for each day, newest first. */
export function dayGroups(txns, m, { withMonth = false, forId } = {}) {
  const days = new Map();
  for (const t of [...txns].sort(newestFirst)) { if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); }
  return [...days].map(([d, list]) => {
    const { spent } = flow(list); const near = dayHeading(d, m.today); const day = showDay(d).replace(',', '');
    return h('section', { class: 'day' }, h('header', {}, h(
      'h3',
      {},
      near === showDay(d) ? day : [near, ' ', h('small', {}, day)],
      withMonth && d.slice(0, 4) !== m.today.slice(0, 4) && [' ', h('small', {}, d.slice(0, 4))]
    ),
      !forId && spent > 0 && h('span', { class: 'num' }, money(spent))),
    h('ul', { class: 'list' }, list.map((t) => txnRow(t, m, forId))));
  });
}
