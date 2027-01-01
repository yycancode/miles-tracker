import { h, s, icon, tile, tabs, empty, button } from '../ui.js';
import { ICONS, categoryLook } from '../icons.js';
import { model } from '../model.js';
import { money } from '../domain/money.js';
import { monthOf, addMonths, showMonth, showMonthShort } from '../domain/dates.js';
import { byCategory, flow } from '../domain/ledger.js';
import { period, monthNav, swipe, dayGroups } from './shared.js';
import { budget } from './budget.js';
import { openTxn } from './txn-form.js';

const view = { show: 'month', kind: 'expense' };
/** Lets another screen open Stats on its budgets. */
export const showBudget = () => { view.show = 'budget'; };
const MAX_SLICES = 8;
const yearly = () => view.show === 'year';
const inSpan = (t) => (yearly() ? t.date.slice(0, 4) === period.value.slice(0, 4) : monthOf(t.date) === period.value);

export function stats(redraw) {
  const m = model();
  const set = (k) => (v) => { view[k] = v; redraw(); };
  const show = tabs('Show', [['month', 'Month'], ['year', 'Year'], ['budget', 'Budget']], view.show, set('show'));
  if (view.show === 'budget') return [show, swipe(h('div', { class: 'ledger' }, monthNav(redraw), budget(period.value)), redraw)];
  const step = yearly() ? 12 : 1;
  const shown = m.txns.filter(inSpan);
  const f = flow(shown);
  const total = (k, label, cents) => h('button', { type: 'button', 'aria-pressed': String(view.kind === k), 'data-key': `kind-${k}`, onclick: () => set('kind')(k) }, h('span', {}, label), ' ', h('strong', { class: 'num' }, money(cents)));
  return [show, swipe(h('div', { class: 'ledger' }, monthNav(redraw, step, yearly() ? period.value.slice(0, 4) : undefined),
    h('div', { class: 'kinds', role: 'group', 'aria-label': 'Kind' }, total('income', 'Income', f.income), total('expense', 'Expenses', f.spent)),
    breakdown(m, shown)), redraw, step), trend(m, view.kind, null, redraw)];
}

function breakdown(m, shown) {
  const rows = [...byCategory(shown, view.kind, m.book.root)].sort((a, b) => b[1] - a[1]);
  if (!rows.length) return empty(view.kind === 'income' ? 'No income in this period.' : 'No spending in this period.', button('Add entry', () => openTxn(null, { type: view.kind }), 'primary'));
  const positive = rows.filter(([, n]) => n > 0);
  const total = positive.reduce((n, [, c]) => n + c, 0);
  const slices = positive.length > MAX_SLICES ? positive.slice(0, MAX_SLICES - 1) : positive;
  const rest = total - slices.reduce((n, [, c]) => n + c, 0);
  const share = (n) => { const p = n / total * 100; return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`; };
  // A colour used earlier in the list gets a darker step, so two never look the same. The icon tells them apart too.
  const seen = new Map();
  const looks = new Map(rows.map(([id]) => { const [name, tone] = categoryLook(id, m.book); const n = seen.get(tone) || 0; seen.set(tone, n + 1); return [id, { name, tone, step: ['', 'step-1', 'step-2'][n % 3] }]; }));
  const parts = slices.map(([id, n]) => ({ id, n, look: looks.get(id), label: `${m.book.name(id)}, ${money(n)}, ${share(n)}` }));
  if (rest > 0) parts.push({ n: rest, label: `Everything else, ${money(rest)}` });
  return h('div', { class: 'breakdown' }, total > 0 && pie(parts, total),
    h('ul', { class: 'list' }, rows.map(([id, n]) => { const x = looks.get(id); return h('li', {}, h('a', { class: 'item', href: `#category/${encodeURIComponent(id)}` },
      tile([x.name, x.tone], x.step), h('span', { class: 'grow' }, m.book.name(id), n > 0 && h('small', { class: 'num' }, share(n))), h('span', { class: 'num' }, money(n)), icon('right'))); })));
}

function pie(parts, total) {
  const at = (f, r) => [(100 + r * Math.sin(f * 2 * Math.PI)).toFixed(2), (100 - r * Math.cos(f * 2 * Math.PI)).toFixed(2)];
  let from = 0;
  const shapes = parts.flatMap((p) => {
    const size = p.n / total; const to = from + size;
    const big = size > 0.5 ? 1 : 0;
    // A single full ring needs two half arcs, because an arc can't end where it starts.
    const ring = (r) => `M100 ${100 - r}A${r} ${r} 0 1 1 100 ${100 + r}A${r} ${r} 0 1 1 100 ${100 - r}Z`;
    const d = size > 0.999 ? ring(96) + ring(62) : `M${at(from, 96).join(' ')}A96 96 0 ${big} 1 ${at(to, 96).join(' ')}L${at(to, 62).join(' ')}A62 62 0 ${big} 0 ${at(from, 62).join(' ')}Z`;
    const [x, y] = at(from + size / 2, 79);
    from = to;
    const path = s('path', { d, class: p.look ? `slice tone-${p.look.tone} ${p.look.step}` : 'slice rest', 'fill-rule': 'evenodd' }, Object.assign(s('title'), { textContent: p.label }));
    if (p.id) path.addEventListener('click', () => { location.hash = `category/${encodeURIComponent(p.id)}`; });
    return [path, p.look && size > 0.06 ? s('path', { d: ICONS[p.look.name], class: 'mark', transform: `translate(${(x - 8).toFixed(2)} ${(y - 8).toFixed(2)}) scale(.667)` }) : null].filter(Boolean);
  });
  // The list beside it carries every name and amount, so the chart itself is one image.
  return h('div', { class: 'pie' }, s('svg', { viewBox: '0 0 200 200', role: 'img', 'aria-label': `Split by category: ${parts.map((p) => p.label).join('; ')}` }, shapes), h('p', { 'aria-hidden': 'true' }, h('small', {}, view.kind === 'income' ? 'Received' : 'Spent'), h('strong', { class: 'num' }, money(total))));
}

/** Twelve months of totals, ending with the month on screen (or the latest month, if that's sooner). */
function trend(m, kind, categoryId, redraw) {
  const end = yearly() ? `${period.value.slice(0, 4)}-12` : period.value;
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
      onmouseenter: () => show(i), onfocus: () => show(i), onmouseleave: () => show(now), onclick: () => { period.month = x; view.show = 'month'; redraw(); } },
    h('span', { class: 'column' }, h('span', { vars: { height: `${Math.max(0, values[i]) / max * 100}%` } })), h('small', { 'aria-hidden': 'true' }, showMonthShort(x).slice(0, 1))))));
}

export function category(redraw, id) {
  const m = model();
  const c = m.book.get(id);
  const kind = c?.kind || 'expense';
  const step = yearly() ? 12 : 1;
  const label = yearly() ? period.value.slice(0, 4) : undefined;
  const list = m.txns.filter((t) => inSpan(t) && (kind === 'income' ? t.type === 'income' : t.type === 'expense' || t.type === 'refund') && m.book.root(t.category || (kind === 'income' ? 'income-other' : 'other')) === id);
  const subs = [...byCategory(list, kind)].sort((a, b) => b[1] - a[1]);
  const total = subs.reduce((n, [, x]) => n + x, 0);
  return { title: m.book.name(id), back: 'stats', body: [swipe(h('div', { class: 'ledger' }, monthNav(redraw, step, label), h('p', { class: 'figure num' }, money(total)),
    (subs.length > 1 || (subs[0] && subs[0][0] !== id)) && h('ul', { class: 'list' }, subs.map(([k, n]) => h('li', { class: 'item' }, tile(categoryLook(k, m.book), 'small'), h('span', { class: 'grow' }, k === id ? `${m.book.name(id)}, no subcategory` : m.book.name(k)), h('span', { class: 'num' }, money(n)))))), redraw, step),
  trend(m, kind, id, redraw), h('div', { class: 'ledger' }, list.length ? dayGroups(list, m, { withMonth: !!label }) : h('p', { class: 'muted' }, 'Nothing recorded in this period.'))] };
}
