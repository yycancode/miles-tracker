import { h, s, tabs, empty, button } from '../ui.js';
import { model } from '../model.js';
import { money } from '../domain/money.js';
import { monthOf, addMonths, showMonth, showMonthShort } from '../domain/dates.js';
import { byCategory, flow } from '../domain/ledger.js';
import { period, monthNav, swipe, dayGroups } from './shared.js';
import { budget } from './budget.js';
import { openTxn } from './txn-form.js';

const view = { mode: 'stats', span: 'month', kind: 'expense' };
const SLOTS = 8;
const MAX_SLICES = 7;
const inSpan = (t) => (view.span === 'year' ? t.date.slice(0, 4) === period.value.slice(0, 4) : monthOf(t.date) === period.value);

/** Each category keeps its own colour where possible, whatever its rank that month. */
function colours(ids, book) {
  const order = [...book.top('expense', true), ...book.top('income', true)].map((c) => c.id);
  const used = new Set(); const out = new Map();
  for (const id of ids) {
    let n = Math.max(0, order.indexOf(id)) % SLOTS;
    while (used.has(n)) n = (n + 1) % SLOTS;
    used.add(n); out.set(id, `slot-${n + 1}`);
  }
  return out;
}

export function stats(redraw) {
  const m = model();
  const mode = tabs('Show', [['stats', 'Stats'], ['budget', 'Budget']], view.mode, (v) => { view.mode = v; redraw(); }, 'switcher');
  if (view.mode === 'budget') return [mode, swipe(h('div', { class: 'ledger' }, monthNav(redraw), budget(period.value)), redraw)];
  const step = view.span === 'year' ? 12 : 1;
  const shown = m.txns.filter(inSpan);
  const f = flow(shown);
  const set = (k) => (v) => { view[k] = v; redraw(); };
  return [h('div', { class: 'between' }, mode, tabs('Period', [['month', 'Month'], ['year', 'Year']], view.span, set('span'), 'switcher')),
    swipe(h('div', { class: 'ledger' }, monthNav(redraw, step, view.span === 'year' ? period.value.slice(0, 4) : undefined),
      tabs('Kind', [['income', `Income ${money(f.income)}`], ['expense', `Expenses ${money(f.spent)}`]], view.kind, set('kind')),
      breakdown(m, shown)), redraw, step),
    trend(m, view.kind, null, redraw)];
}

function breakdown(m, shown) {
  const rows = [...byCategory(shown, view.kind, m.book.root)].sort((a, b) => b[1] - a[1]);
  if (!rows.length) return empty(view.kind === 'income' ? 'No income in this period.' : 'No spending in this period.', button('Add entry', () => openTxn(null, { type: view.kind }), 'primary'));
  const positive = rows.filter(([, n]) => n > 0);
  const total = positive.reduce((n, [, c]) => n + c, 0);
  const slices = positive.length > MAX_SLICES + 1 ? positive.slice(0, MAX_SLICES) : positive.slice(0, SLOTS);
  const colour = colours(slices.map(([id]) => id), m.book);
  const rest = total - slices.reduce((n, [, c]) => n + c, 0);
  const share = (n) => { const p = n / total * 100; return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`; };
  return h('div', { class: 'breakdown' },
    total > 0 && pie([...slices.map(([id, n]) => ({ id, n, cls: colour.get(id), label: `${m.book.name(id)}, ${money(n)}, ${share(n)}` })), ...(rest > 0 ? [{ n: rest, cls: 'slot-rest', label: `Everything else, ${money(rest)}` }] : [])], total),
    h('ul', { class: 'list' }, rows.map(([id, n]) => h('li', {}, h('a', { class: 'item', href: `#category/${encodeURIComponent(id)}` },
      h('span', { class: `swatch ${colour.get(id) || 'slot-rest'}`, 'aria-hidden': 'true' }), h('span', { class: 'share num' }, n > 0 ? share(n) : ''), h('span', { class: 'grow' }, m.book.name(id)), h('span', { class: 'num' }, money(n)))))));
}

function pie(parts, total) {
  const at = (f, r) => [(100 + r * Math.sin(f * 2 * Math.PI)).toFixed(2), (100 - r * Math.cos(f * 2 * Math.PI)).toFixed(2)].join(' ');
  let from = 0;
  const shapes = parts.map((p) => {
    const size = p.n / total; const to = from + size;
    const big = size > 0.5 ? 1 : 0;
    // A single full ring needs two half arcs, because an arc can't end where it starts.
    const ring = (r) => `M100 ${100 - r}A${r} ${r} 0 1 1 100 ${100 + r}A${r} ${r} 0 1 1 100 ${100 - r}Z`;
    const d = size > 0.999 ? ring(96) + ring(56) : `M${at(from, 96)}A96 96 0 ${big} 1 ${at(to, 96)}L${at(to, 56)}A56 56 0 ${big} 0 ${at(from, 56)}Z`;
    from += p.n / total;
    const path = s('path', { d, class: p.cls, 'fill-rule': 'evenodd' }, Object.assign(s('title'), { textContent: p.label }));
    if (p.id) path.addEventListener('click', () => { location.hash = `category/${encodeURIComponent(p.id)}`; });
    return path;
  });
  // The list beside it carries every name and amount, so the chart itself is one image.
  return h('div', { class: 'pie' }, s('svg', { viewBox: '0 0 200 200', role: 'img', 'aria-label': `Split by category: ${parts.map((p) => p.label).join('; ')}` }, shapes), h('p', { 'aria-hidden': 'true' }, h('small', {}, 'Total'), h('strong', { class: 'num' }, money(total))));
}

/** Twelve months of totals, ending with the month on screen (or the latest month, if that's sooner). */
function trend(m, kind, categoryId, redraw) {
  const end = view.span === 'year' ? `${period.value.slice(0, 4)}-12` : period.value;
  const months = Array.from({ length: 12 }, (_, i) => addMonths(end, i - 11));
  const values = months.map((x) => {
    const list = m.txns.filter((t) => monthOf(t.date) === x);
    if (categoryId) return byCategory(list, kind, m.book.root).get(categoryId) || 0;
    const f = flow(list); return kind === 'income' ? f.income : f.spent;
  });
  const max = Math.max(...values, 1);
  const caption = h('p', { class: 'between' }); const show = (i) => caption.replaceChildren(h('span', {}, showMonth(months[i])), h('strong', { class: 'num' }, money(values[i])));
  const now = Math.max(0, months.indexOf(period.value)); show(now);
  return h('section', {}, h('h2', {}, kind === 'income' ? 'Income by month' : 'Spending by month'), caption,
    h('div', { class: 'trend' }, months.map((x, i) => h('button', { type: 'button', 'aria-label': `${showMonth(x)}, ${money(values[i])}`, 'aria-pressed': String(x === period.value), 'data-key': `bar-${x}`,
      onmouseenter: () => show(i), onfocus: () => show(i), onmouseleave: () => show(now), onclick: () => { period.month = x; view.span = 'month'; redraw(); } },
    h('span', { class: 'column' }, h('span', { vars: { height: `${Math.max(0, values[i]) / max * 100}%` } })), h('small', { 'aria-hidden': 'true' }, showMonthShort(x).slice(0, 1))))));
}

export function category(redraw, id) {
  const m = model();
  const c = m.book.get(id);
  const kind = c?.kind || 'expense';
  const step = view.span === 'year' ? 12 : 1;
  const label = view.span === 'year' ? period.value.slice(0, 4) : undefined;
  const list = m.txns.filter((t) => inSpan(t) && (kind === 'income' ? t.type === 'income' : t.type === 'expense' || t.type === 'refund') && m.book.root(t.category || (kind === 'income' ? 'income-other' : 'other')) === id);
  const subs = [...byCategory(list, kind)].sort((a, b) => b[1] - a[1]);
  const total = subs.reduce((n, [, x]) => n + x, 0);
  return { title: m.book.name(id), back: 'stats', body: [swipe(h('div', { class: 'ledger' }, monthNav(redraw, step, label), h('p', { class: 'figure num' }, money(total)),
    (subs.length > 1 || (subs[0] && subs[0][0] !== id)) && h('ul', { class: 'list' }, subs.map(([k, n]) => h('li', { class: 'item' }, h('span', { class: 'grow' }, k === id ? `${m.book.name(id)}, no subcategory` : m.book.name(k)), h('span', { class: 'num' }, money(n)))))), redraw, step),
  trend(m, kind, id, redraw), h('div', { class: 'ledger' }, list.length ? dayGroups(list, m, { withMonth: !!label }) : h('p', { class: 'muted' }, 'Nothing recorded in this period.'))] };
}
