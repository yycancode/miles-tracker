import { h, input, select, empty, button } from '../ui.js';
import { model } from '../model.js';
import { money, count } from '../domain/money.js';
import { monthOf, showMonth, showDay, showDate } from '../domain/dates.js';
import { wholeMiles } from '../domain/miles.js';
import { CATEGORIES, categoryName } from '../presets.js';
import { monthSpend } from '../domain/ledger.js';
import { openTxn } from './txn-form.js';

const filter = { text: '', month: null, account: '', category: '' };
const PAGE = 200;

function title(t, m) {
  if (t.type === 'transfer') return `${m.cards.some((c) => c.id === t.toId) ? 'Payment to' : 'Transfer to'} ${m.name(t.toId)}`;
  if (t.type === 'adjustment') return 'Balance adjustment';
  return t.merchant || (t.type === 'income' ? 'Income' : categoryName(t.category));
}
export function txnRow(t, m) {
  const miles = m.cards.find((c) => c.id === t.accountId)?.earned.byTxn.get(t.id)?.miles;
  const plus = t.type === 'income' || t.type === 'refund' || (t.type === 'adjustment' && t.amountCents > 0);
  const detail = [t.type === 'refund' && 'Refund', t.category && t.merchant && categoryName(t.category), m.name(t.accountId)].filter(Boolean).join(', ');
  return h('li', {}, h('button', { type: 'button', class: 'item', onclick: () => openTxn(t) },
    h('span', { class: 'grow' }, h('strong', {}, title(t, m)), h('small', {}, detail)),
    h('span', { class: 'right num' }, h('span', { class: plus ? 'plus' : '' }, `${plus ? '+' : ''}${money(t.amountCents)}`), miles ? h('small', {}, `${count(wholeMiles(miles))} miles`) : null)));
}

export function expenses() {
  const m = model();
  filter.month ??= monthOf(m.today);
  if (![...m.cards, ...m.accounts].some((a) => a.id === filter.account)) filter.account = '';
  const months = [...new Set([monthOf(m.today), filter.month, ...m.txns.map((t) => monthOf(t.date))])].filter((x) => x !== 'all').sort().reverse();
  const out = h('div');
  let limit = PAGE;
  const draw = () => {
    const q = filter.text.trim().toLowerCase();
    const rows = m.txns.filter((t) => (filter.month === 'all' || monthOf(t.date) === filter.month)
      && (!filter.account || t.accountId === filter.account || t.toId === filter.account)
      && (!filter.category || t.category === filter.category)
      && (!q || `${title(t, m)} ${t.note || ''} ${m.name(t.accountId)} ${t.category ? categoryName(t.category) : ''} ${(Math.abs(t.amountCents) / 100).toFixed(2)}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
    if (!rows.length) { out.replaceChildren(empty(m.txns.length ? 'No entries match.' : 'No entries yet.', !m.txns.length && button('Add entry', () => openTxn(), 'primary'))); return; }
    const spent = [...new Set(rows.map((t) => monthOf(t.date)))].reduce((n, x) => n + monthSpend(rows, x).total, 0);
    const days = new Map();
    for (const t of rows.slice(0, limit)) { if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); }
    out.replaceChildren(h('p', { class: 'muted' }, `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}, ${money(spent)} spent`),
      ...[...days].map(([d, list]) => h('section', { class: 'day' }, h('h3', {}, d.slice(0, 4) === m.today.slice(0, 4) ? showDay(d) : showDate(d)), h('ul', { class: 'list' }, list.map((t) => txnRow(t, m))))),
      ...(rows.length > limit ? [button('Show more', () => { limit += PAGE; draw(); }, 'wide')] : []));
  };
  const pick = (key, options, label) => select(options, filter[key], { 'aria-label': label, onchange: (e) => { filter[key] = e.target.value; limit = PAGE; draw(); } });
  draw();
  return [h('div', { class: 'filters' },
    input({ type: 'search', placeholder: 'Search', 'aria-label': 'Search entries', value: filter.text, oninput: (e) => { filter.text = e.target.value; limit = PAGE; draw(); } }),
    pick('month', [['all', 'All months'], ...months.map((x) => [x, showMonth(x)])], 'Month'),
    pick('category', [['', 'All categories'], ...CATEGORIES.map((c) => [c.id, c.name])], 'Category'),
    pick('account', [['', 'All cards and accounts'], ...m.cards.map((c) => [c.id, c.name]), ...m.accounts.map((a) => [a.id, a.name])], 'Card or account')), out];
}
