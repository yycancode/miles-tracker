import { h, s, icon, tile, tabs, select, section, empty, button } from '../ui.js';
import { categoryLook } from '../icons.js';
import { model } from '../model.js';
import { money, plain } from '../domain/money.js';
import { monthOf, addMonths, showMonth, showMonthShort } from '../domain/dates.js';
import { byCategory, flow } from '../domain/ledger.js';
import { period, monthNav, swipe, dayGroups } from './shared.js';
import { budget } from './budget.js';
import { openTxn } from './txn-form.js';

const view = { span: 'month', kind: 'expense' };
/** Lets another screen open Stats on its budgets. */
export const showBudget = () => { view.kind = 'budget'; };
/** More slices than this can't be told apart, so the rest become one. */
const MAX_SLICES = 7;
// Budgets are monthly, so the year doesn't apply there.
const yearly = () => view.span === 'year' && view.kind !== 'budget';
const inSpan = (t) => (yearly() ? t.date.slice(0, 4) === period.value.slice(0, 4) : monthOf(t.date) === period.value);

export function stats(redraw) {
  const m = model(); const budgets = view.kind === 'budget';
  const set = (k) => (v) => { view[k] = v; redraw(); };
  const step = yearly() ? 12 : 1;
  const shown = m.txns.filter(inSpan);
  const f = flow(shown);
  const limit = m.budgets.find((b) => b.category === '_total')?.limitCents;
  const spent = yearly() ? flow(m.txns.filter((t) => monthOf(t.date) === period.value)).spent : f.spent;
  return { month: monthNav(redraw, step, yearly() ? period.value.slice(0, 4) : undefined),
    actions: budgets ? [] : [select([['month', 'Month'], ['year', 'Year']], view.span, { 'aria-label': 'Show', 'data-key': 'span', onchange: (e) => set('span')(e.target.value) })],
    tabs: tabs('Kind', [['expense', 'Expenses', plain(f.spent)], ['income', 'Income', plain(f.income)], ['budget', 'Budget', !limit ? 'Not Set' : spent > limit ? `${plain(spent - limit)} over` : `${plain(limit - spent)} left`]], view.kind, set('kind')),
    body: [swipe(h('div', { class: 'ledger' }, budgets ? budget(period.value) : breakdown(m, shown)), redraw, step), !budgets && trend(m, view.kind, null, redraw)] };
}

function breakdown(m, shown) {
  const rows = [...byCategory(shown, view.kind, m.book.root)].sort((a, b) => b[1] - a[1]);
  if (!rows.length) return empty(view.kind === 'income' ? 'No income in this period.' : 'No spending in this period.', button('Add Entry', () => openTxn(null, { type: view.kind }), 'primary'));
  const positive = rows.filter(([, n]) => n > 0);
  const total = positive.reduce((n, [, c]) => n + c, 0);
  const slices = positive.length > MAX_SLICES ? positive.slice(0, MAX_SLICES - 1) : positive;
  const rest = total - slices.reduce((n, [, c]) => n + c, 0);
  const share = (n) => { const p = n / total * 100; return p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`; };
  // Each category keeps its own colour. One used earlier in the list gets another step, so two never look the same.
  const seen = new Map();
  const looks = new Map(slices.map(([id]) => { const [, tone] = categoryLook(id, m.book); const n = seen.get(tone) || 0; seen.set(tone, n + 1); return [id, `tone-${tone} ${['', 'step-1', 'step-2'][n % 3]}`]; }));
  const parts = slices.map(([id, n]) => ({ id, n, look: looks.get(id), name: m.book.name(id), share: share(n) }));
  if (rest > 0) parts.push({ n: rest, look: 'rest', name: 'Others', share: share(rest) });
  const row = ([id, n]) => h('li', {}, h('a', { class: 'item', href: `#category/${encodeURIComponent(id)}` },
    h('span', { class: `badge num ${looks.get(id) || 'rest'}` }, n > 0 ? share(n) : '–'), h('span', { class: 'grow' }, m.book.name(id)), h('span', { class: 'num' }, plain(n)), icon('right')));
  return h('div', { class: 'breakdown' }, total > 0 && pie(parts, total), h('ul', { class: 'list' }, rows.slice(0, rest > 0 ? slices.length : rows.length).map(row)),
    rest > 0 && section('Others', h('span', { class: 'num' }, plain(rest)), h('ul', { class: 'list' }, rows.slice(slices.length).map(row))));
}

/** A pie with a name and share beside each slice. The list below has every figure, so the chart itself is one image. */
function pie(parts, total) {
  // The picture scales with the page, so its text follows the Font Size setting here.
  const k = Math.min(1.25, Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16));
  const [W, H, X, Y, R] = [360, Math.round(226 * k), 180, 113 * k, 80]; const GAP = 30 * k; const most = Math.round(11 / k);
  const at = (f, r) => [X + r * Math.sin(f * 2 * Math.PI), Y - r * Math.cos(f * 2 * Math.PI)];
  const text = (v) => v.map((n) => n.toFixed(2)).join(' ');
  let from = 0;
  const arcs = parts.map((p) => { const size = p.n / total; const a = { ...p, from, to: from + size, mid: from + size / 2, size }; from += size; return a; });
  const shapes = arcs.map((a) => {
    // A single full slice needs two half arcs, because an arc can't end where it starts.
    const d = a.size > 0.999 ? `M${X} ${Y - R}A${R} ${R} 0 1 1 ${X} ${Y + R}A${R} ${R} 0 1 1 ${X} ${Y - R}Z` : `M${X} ${Y}L${text(at(a.from, R))}A${R} ${R} 0 ${a.size > 0.5 ? 1 : 0} 1 ${text(at(a.to, R))}Z`;
    const path = s('path', { d, class: `slice ${a.look}` }, Object.assign(s('title'), { textContent: `${a.name}, ${money(a.n)}, ${a.share}` }));
    if (a.id) path.addEventListener('click', () => { location.hash = `category/${encodeURIComponent(a.id)}`; });
    return path;
  });
  // Names line up in a column on each side, pushed apart where slices are thin.
  const labels = [1, -1].flatMap((side) => {
    const list = arcs.filter((a) => (a.size > 0.999 ? side === 1 : (a.mid < 0.5) === (side === 1))).map((a) => ({ ...a, y: at(a.mid, R + 12)[1] })).sort((a, b) => a.y - b.y);
    // Crowded names spread evenly both ways, so each line stays clear of the pie, then stay within the picture.
    for (let n = 0; n < 60; n++) for (let i = 1; i < list.length; i++) { const over = GAP - (list[i].y - list[i - 1].y); if (over > 0) { list[i - 1].y -= over / 2; list[i].y += over / 2; } }
    list.forEach((a, i) => { a.y = Math.max(a.y, i ? list[i - 1].y + GAP : 12); });
    for (let i = list.length - 1; i >= 0; i--) list[i].y = Math.min(list[i].y, i === list.length - 1 ? H - 18 : list[i + 1].y - GAP);
    return list.flatMap((a) => {
      const x = X + side * (R + 22); const anchor = side === 1 ? 'start' : 'end'; const name = a.name.length > most ? `${a.name.slice(0, most - 1).trim()}…` : a.name;
      return [s('polyline', { points: `${text(at(a.mid, R))} ${text(at(a.mid, R + 7))} ${X + side * (R + 15)} ${a.y} ${x - side * 3} ${a.y}` }),
        Object.assign(s('text', { x, y: a.y + 3, 'text-anchor': anchor }), { textContent: name }), Object.assign(s('text', { x, y: a.y + 3 + 14 * k, 'text-anchor': anchor, class: 'share' }), { textContent: a.share })];
    });
  });
  return h('div', { class: 'pie', vars: { '--k': k } }, s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Split by category: ${parts.map((p) => `${p.name}, ${money(p.n)}, ${p.share}`).join('; ')}` }, shapes, labels));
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
  return section(kind === 'income' ? 'Income by Month' : 'Spending by Month', null, h('div', { class: 'chart' }, caption,
    h('div', { class: 'trend' }, months.map((x, i) => h('button', { type: 'button', 'aria-label': `${showMonth(x)}, ${money(values[i])}`, 'aria-pressed': String(x === period.value), 'data-key': `bar-${x}`,
      onmouseenter: () => show(i), onfocus: () => show(i), onmouseleave: () => show(now), onclick: () => { period.month = x; view.span = 'month'; redraw(); } },
    h('span', { class: 'column' }, h('span', { vars: { height: `${Math.max(0, values[i]) / max * 100}%` } })), h('small', { 'aria-hidden': 'true' }, showMonthShort(x).slice(0, 1)))))));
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
  return { title: m.book.name(id), back: 'stats', body: [swipe(h('div', { class: 'ledger' }, monthNav(redraw, step, label), h('div', { class: 'net' }, h('p', { class: 'muted' }, kind === 'income' ? 'Received' : 'Spent'), h('p', { class: 'figure num' }, money(total))),
    (subs.length > 1 || (subs[0] && subs[0][0] !== id)) && h('ul', { class: 'list' }, subs.map(([k, n]) => h('li', { class: 'item' }, tile(categoryLook(k, m.book)), h('span', { class: 'grow' }, k === id ? `${m.book.name(id)}, no subcategory` : m.book.name(k)), h('span', { class: 'num' }, plain(n)))))), redraw, step),
  trend(m, kind, id, redraw), h('div', { class: 'ledger' }, list.length ? dayGroups(list, m, { withMonth: !!label }) : h('p', { class: 'muted' }, 'Nothing recorded in this period.'))] };
}
