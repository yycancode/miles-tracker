import { h, s, tile, tabs, select, section, empty, button } from '../ui.js';
import { categoryLook } from '../icons.js';
import { model } from '../model.js';
import { money } from '../domain/money.js';
import { monthOf, addMonths, showMonth, showMonthShort } from '../domain/dates.js';
import { byCategory, byAccount, flow } from '../domain/ledger.js';
import { period, monthNav, swipe, dayGroups, face } from './shared.js';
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
  return { month: monthNav(redraw, step, yearly() ? period.value.slice(0, 4) : undefined),
    actions: budgets ? [] : [select([['month', 'Month'], ['year', 'Year']], view.span, { 'aria-label': 'Show', 'data-key': 'span', onchange: (e) => set('span')(e.target.value) })],
    tabs: tabs('Kind', [['expense', 'Expenses'], ['income', 'Income'], ['budget', 'Budget']], view.kind, set('kind')),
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
  const looks = new Map(slices.map(([id]) => {
    const [, tone] = categoryLook(id, m.book);
    const n = seen.get(tone) || 0;
    seen.set(tone, n + 1);
    return [id, `tone-${tone} ${['', 'step-1', 'step-2'][n % 3]}`];
  }));
  const parts = slices.map(([id, n]) => ({ id, n, look: looks.get(id), name: m.book.name(id), share: share(n) }));
  if (rest > 0) parts.push({ n: rest, look: 'rest', name: 'Others', share: share(rest) });
  const row = ([id, n]) => h('li', {}, h('a', { class: 'item slim', href: `#category/${encodeURIComponent(id)}` },
    tile(categoryLook(id, m.book), looks.get(id) || 'rest'), h(
      'span',
      { class: 'grow' },
      h('strong', {}, m.book.name(id))
    ), h('span', { class: 'pct num' }, n > 0 ? share(n) : '–'), h('span', { class: 'num' }, money(n))));
  const paid = [...byAccount(shown, view.kind)].sort((a, b) => b[1] - a[1]); const has = (id) => [...m.cards, ...m.accounts, ...m.debits, ...m.people, ...m.closed].some((a) => a.id === id);
  const paidRow = ([id, n]) => h(
    'li',
    {},
    h(
      has(id) ? 'a' : 'span',
      { class: 'item', href: has(id) ? `#account/${encodeURIComponent(id)}` : null },
      face(id, m),
      h('span', { class: 'grow' }, h('strong', {}, m.name(id))),
      h('span', { class: 'num' }, money(n))
    )
  );
  const onlyCards = paid.every(([id]) => [...m.cards, ...m.debits].some((c) => c.id === id));
  return h('div', { class: 'breakdown' }, total > 0 && pie(parts, total), h('ul', { class: 'list' }, rows.slice(0, rest > 0 ? slices.length : rows.length).map(row)),
    rest > 0 && section('Others', h('span', { class: 'num' }, money(rest)), h('ul', { class: 'list' }, rows.slice(slices.length).map(row))),
    section(view.kind === 'income' ? 'By Account' : onlyCards ? 'By Card' : 'By Card and Account', null, h('ul', { class: 'list' }, paid.map(paidRow))));
}

/** A pie, with the total and the biggest category in words beside it. The list below has every figure, so the chart itself is one image. */
function pie(parts, total) {
  const R = 49; const at = (f) => [50 + R * Math.sin(f * 2 * Math.PI), 50 - R * Math.cos(f * 2 * Math.PI)].map((n) => n.toFixed(2)).join(' ');
  let from = 0;
  const shapes = parts.map((p) => {
    const size = p.n / total; const to = from + size;
    // A single full slice needs two half arcs, because an arc can't end where it starts.
    const d = size > 0.999 ? `M50 ${50 - R}A${R} ${R} 0 1 1 50 ${50 + R}A${R} ${R} 0 1 1 50 ${50 - R}Z` : `M50 50L${at(from)}A${R} ${R} 0 ${size > 0.5 ? 1 : 0} 1 ${at(to)}Z`; from = to;
    const path = s('path', { d, class: `slice ${p.look}` }, Object.assign(s('title'), { textContent: `${p.name}, ${money(p.n)}, ${p.share}` }));
    if (p.id) path.addEventListener('click', () => { location.hash = `category/${encodeURIComponent(p.id)}`; });
    return path;
  });
  const income = view.kind === 'income';
  return h('div', { class: 'pie' }, s(
    'svg',
    {
      viewBox: '0 0 100 100',
      role: 'img',
      'aria-label': `Split by category: ${parts.map((p) => `${p.name}, ${money(p.n)}, ${p.share}`).join('; ')}`
    },
    shapes
  ),
    h('p', {}, income ? 'Income' : 'Expenses', ' ', h('strong', { class: 'num' }, money(total)), ` ${parts[0].share} ${income ? 'from' : 'on'} ${parts[0].name}`));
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
    h('div', { class: 'trend' }, months.map((x, i) => h('button', {
      type: 'button',
      'aria-label': `${showMonth(x)}, ${money(values[i])}`,
      'aria-pressed': String(x === period.value),
      'data-key': `bar-${x}`,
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
  return { title: m.book.name(id), back: 'stats', body: [swipe(h('div', { class: 'ledger' }, monthNav(redraw, step, label), h(
    'div',
    { class: 'lead' },
    h('p', { class: 'muted' }, kind === 'income' ? 'Received' : 'Spent'),
    h('p', { class: 'figure num' }, money(total))
  ),
    (subs.length > 1 || (subs[0] && subs[0][0] !== id)) && h(
      'ul',
      { class: 'list section' },
      subs.map(([k, n]) => h(
        'li',
        { class: 'item slim' },
        tile(categoryLook(k, m.book)),
        h('span', { class: 'grow' }, k === id ? `${m.book.name(id)}, no subcategory` : m.book.name(k)),
        h('span', { class: 'num' }, money(n))
      ))
    )), redraw, step),
  trend(m, kind, id, redraw), h('div', { class: 'ledger' }, list.length ? dayGroups(list, m, { withMonth: !!label }) : h('p', { class: 'muted section' }, 'Nothing recorded in this period.'))] };
}
