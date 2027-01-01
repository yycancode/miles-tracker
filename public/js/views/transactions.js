import { h, icon, input, select, empty, button, iconButton, tabs, bar, tile } from '../ui.js';
import { model, store } from '../model.js';
import { money } from '../domain/money.js';
import { monthOf, addMonths, addDays, weeksOf, showMonthShort, showDay } from '../domain/dates.js';
import { flow, billsToPay } from '../domain/ledger.js';
import { backupDue } from '../store.js';
import { period, monthNav, swipe, flowTotals, dayGroups, title } from './shared.js';
import { openTxn } from './txn-form.js';
import { openCard } from './cards.js';
import { openAccount } from './accounts.js';
import { openFavourites } from './manage.js';
import { chaseNotices } from './people.js';
import { exportBackup } from './settings.js';
import { showBudget } from './stats.js';

const view = { tab: 'daily', day: null, search: false, text: '', account: '', category: '' };
const PAGE = 200;
const short = (c) => { const n = Math.abs(c) / 100; return (c < 0 ? '−' : '') + (n >= 10000 ? `${(n / 1000).toFixed(0)}K` : n >= 1000 ? Math.round(n) : n.toFixed(2)); };

export function transactions(redraw) {
  const m = model();
  if (!m.accounts.length && !m.debits.length && !m.cards.length && !m.txns.length) return welcome();
  const actions = [iconButton('search', view.search ? 'Close search' : 'Search', () => { view.search = !view.search; view.text = ''; redraw(); document.querySelector('#main [type=search]')?.focus(); }, { 'aria-pressed': String(view.search) }),
    iconButton('star', 'Favourites', () => openFavourites())];
  if (view.search) return { actions, body: search(m) };
  const yearly = view.tab === 'monthly';
  const year = period.value.slice(0, 4);
  const shown = m.txns.filter((t) => (yearly ? t.date.slice(0, 4) === year : monthOf(t.date) === period.value));
  const body = { daily, calendar, weekly, monthly }[view.tab](m, shown, redraw);
  return { actions, body: [notices(m),
    swipe(h('div', { class: 'ledger' }, monthNav(redraw, yearly ? 12 : 1, yearly ? year : undefined),
      tabs('View', [['daily', 'Daily'], ['calendar', 'Calendar'], ['weekly', 'Weekly'], ['monthly', 'Monthly']], view.tab, (v) => { view.tab = v; redraw(); }),
      flowTotals(shown), body), redraw, yearly ? 12 : 1)] };
}

const welcome = () => h('div', { class: 'welcome' }, h('h2', {}, 'Start with a card or an account'),
  h('p', {}, 'Cards track miles, caps and due dates. Accounts track your bank, cash and e-wallet balances.'),
  h('div', { class: 'row' }, button('Add card', () => openCard(), 'primary'), button('Add account', () => openAccount())),
  h('p', { class: 'hint' }, 'On iPhone or iPad, add this app to your Home Screen before entering anything. Data is saved only on this device. To bring data from another device, import a backup under More. To bring in past spending from Money Manager, use Import entries there.'));

function notices(m) {
  const { ready } = billsToPay(m.cards);
  const limit = m.budgets.find((b) => b.category === '_total')?.limitCents;
  const spent = flow(m.txns.filter((t) => monthOf(t.date) === period.value)).spent;
  const go = icon('right');
  const rows = [
    ready.length > 0 && h('a', { class: 'notice', href: '#accounts' }, tile(['calendar', 'indigo']), h('span', { class: 'grow' }, `${ready.length} ${ready.length === 1 ? 'bill' : 'bills'} ready to pay`), h('strong', { class: 'num' }, money(ready.reduce((n, b) => n + b.statement.remainingCents, 0))), go),
    limit && view.tab !== 'monthly' && h('a', { class: 'notice', href: '#stats', onclick: showBudget }, tile(['budget', 'purple']), h('span', { class: 'bar-row' }, h('span', { class: 'between' }, h('span', {}, 'Budget'), h('span', { class: `num ${spent > limit ? 'warn' : ''}` }, spent > limit ? `${money(spent - limit)} over` : `${money(limit - spent)} left`)), bar(spent / limit, 'Monthly budget used', spent > limit ? 'over' : '')), icon('right')),
    ...chaseNotices(m),
    backupDue(store.state, store.meta) && h('div', { class: 'notice' }, tile(['insurance', 'grey']), h('span', { class: 'grow' }, 'No backup for over a week'), button('Back up', exportBackup, 'small')),
  ].filter(Boolean);
  return rows.length > 0 && h('div', { class: 'list summary' }, rows);
}

const addFirst = (m) => empty(m.txns.length ? 'Nothing recorded in this period.' : 'Nothing recorded yet.', button('Add entry', () => openTxn(), 'primary'));
const daily = (m, shown) => (shown.length ? dayGroups(shown, m) : addFirst(m));

function calendar(m, shown, redraw) {
  const byDay = Map.groupBy ? Map.groupBy(m.txns, (t) => t.date) : m.txns.reduce((a, t) => a.set(t.date, [...(a.get(t.date) || []), t]), new Map());
  const day = view.day && monthOf(view.day) === period.value ? view.day : monthOf(m.today) === period.value ? m.today : `${period.value}-01`;
  const cell = (d) => {
    const f = flow(byDay.get(d) || []);
    return h('button', { type: 'button', class: `cell ${monthOf(d) === period.value ? '' : 'outside'} ${d === m.today ? 'today' : ''}`, 'aria-pressed': String(d === day), 'data-key': `day-${d}`,
      'aria-label': `${showDay(d)}${f.income ? `, income ${money(f.income)}` : ''}${f.spent ? `, expenses ${money(f.spent)}` : ''}`, onclick: () => { view.day = d; period.month = monthOf(d); redraw(); } },
    h('span', { class: 'n' }, String(Number(d.slice(8)))), h('span', { class: 'in' }, f.income ? short(f.income) : ''), h('span', { class: 'out' }, f.spent ? short(f.spent) : ''));
  };
  const list = byDay.get(day) || [];
  return [h('div', { class: 'calendar' }, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => h('span', { class: 'dow' }, x)),
    weeksOf(period.value).flatMap(([from]) => [0, 1, 2, 3, 4, 5, 6].map((n) => cell(addDays(from, n))))),
  list.length ? dayGroups(list, m) : h('p', { class: 'muted' }, `Nothing recorded on ${showDay(day)}.`), button('Add entry for this day', () => openTxn(null, { date: day }))];
}

const sums = (txns) => { const f = flow(txns); return !f.income && !f.spent ? h('span', { class: 'num muted' }, money(0)) : h('span', { class: 'sums num' }, h('span', { class: f.income ? 'in' : 'muted' }, money(f.income)), h('span', { class: f.spent ? 'out' : 'muted' }, money(f.spent)), h('small', {}, money(f.net))); };

function weekly(m) {
  const weeks = weeksOf(period.value).reverse().map(([from, to]) => ({ from, to, list: m.txns.filter((t) => t.date >= from && t.date <= to) }));
  return h('div', { class: 'list' }, weeks.map(({ from, to, list }) => h('details', { class: 'week' },
    h('summary', { class: 'item' }, h('span', { class: 'grow' }, `${Number(from.slice(8))} ${showMonthShort(monthOf(from))} – ${Number(to.slice(8))} ${showMonthShort(monthOf(to))}`), sums(list)),
    list.length ? dayGroups(list, m) : h('p', { class: 'muted pad' }, 'Nothing recorded this week.'))));
}

function monthly(m, shown, redraw) {
  const year = period.value.slice(0, 4);
  const last = year === m.today.slice(0, 4) ? monthOf(m.today) : `${year}-12`;
  const months = []; for (let x = last; x.slice(0, 4) === year; x = addMonths(x, -1)) months.push(x);
  const later = shown.some((t) => monthOf(t.date) > last) ? [...new Set(shown.map((t) => monthOf(t.date)).filter((x) => x > last))].sort().reverse() : [];
  return h('ul', { class: 'list' }, [...later, ...months].map((x) => h('li', {}, h('button', { type: 'button', class: 'item', onclick: () => { period.month = x; view.tab = 'daily'; redraw(); } },
    h('strong', { class: 'grow' }, showMonthShort(x)), sums(shown.filter((t) => monthOf(t.date) === x))))));
}

function search(m) {
  for (const k of ['account', 'category']) if (view[k] && !(k === 'account' ? [...m.cards, ...m.accounts, ...m.debits, ...m.people, ...m.closed].some((a) => a.id === view[k]) : m.book.get(view[k]))) view[k] = '';
  const out = h('div', { class: 'ledger' });
  let limit = PAGE;
  const draw = () => {
    const q = view.text.trim().toLowerCase();
    const rows = m.txns.filter((t) => (!view.account || t.accountId === view.account || t.toId === view.account || t.split?.people.some((p) => p.id === view.account))
      && (!view.category || t.category === view.category || (t.category && m.book.root(t.category) === view.category))
      && (!q || `${title(t, m)} ${t.note || ''} ${m.name(t.accountId)} ${t.category ? m.book.fullName(t.category) : ''} ${(Math.abs(t.amountCents) / 100).toFixed(2)}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
    out.replaceChildren(h('p', { class: 'muted' }, `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`), rows.length ? flowTotals(rows) : empty('No entries match.'),
      ...dayGroups(rows.slice(0, limit), m, { withMonth: true }), ...(rows.length > limit ? [button('Show more', () => { limit += PAGE; draw(); }, 'wide')] : []));
  };
  const pick = (key, options, label) => select(options, view[key], { 'aria-label': label, onchange: (e) => { view[key] = e.target.value; limit = PAGE; draw(); } });
  draw();
  return [h('div', { class: 'filters' },
    input({ type: 'search', placeholder: 'Search all months', 'aria-label': 'Search entries', value: view.text, oninput: (e) => { view.text = e.target.value; limit = PAGE; draw(); } }),
    pick('category', [['', 'All categories'], ...[...m.book.top('expense', true), ...m.book.top('income', true)].flatMap((c) => [c, ...m.book.children(c.id, true)]).map((c) => [c.id, m.book.fullName(c.id)])], 'Category'),
    pick('account', [['', 'All cards and accounts'], ...m.cards.map((c) => [c.id, c.name]), ...[...m.debits, ...m.accounts, ...m.people].map((a) => [a.id, a.name]), ...m.closed.map((a) => [a.id, `${a.name} (closed)`])], 'Card, account or friend')), out];
}
