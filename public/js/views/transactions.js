import { h, icon, input, select, empty, button, iconButton, tabs, bar } from '../ui.js';
import { model, store } from '../model.js';
import { money, plain } from '../domain/money.js';
import { monthOf, addMonths, addDays, weeksOf, showMonth, showMonthShort, showDay } from '../domain/dates.js';
import { flow, billsToPay } from '../domain/ledger.js';
import { backupDue } from '../store.js';
import { period, monthNav, swipe, flowTotals, dayGroups, title } from './shared.js';
import { dueText } from './bills.js';
import { openTxn, payPreset } from './txn-form.js';
import { openCard } from './cards.js';
import { openAccount } from './accounts.js';
import { chaseNotices } from './people.js';
import { exportBackup } from './settings.js';
import { showBudget } from './stats.js';

const view = { tab: 'daily', day: null, search: false, text: '', account: '', category: '' };
const PAGE = 200;
export const leaveSearch = () => { view.search = false; view.text = ''; };
const short = (c) => {
  const n = Math.abs(c) / 100;
  return (c < 0 ? '−' : '') + (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 10000 ? `${(n / 1000).toFixed(0)}K` : n >= 1000 ? Math.round(n) : n.toFixed(2));
};

export function transactions(redraw) {
  const m = model();
  if (!m.accounts.length && !m.debits.length && !m.cards.length && !m.txns.length) return welcome();
  const actions = [iconButton(
    'search',
    view.search ? 'Close search' : 'Search',
    () => { view.search = !view.search; view.text = ''; redraw(); document.querySelector('#main [type=search]')?.focus(); },
    { 'aria-pressed': String(view.search) }
  )];
  if (view.search) return { actions, title: 'Search', tab: 'transactions', body: search(m) };
  const yearly = view.tab === 'monthly';
  const year = period.value.slice(0, 4);
  const shown = m.txns.filter((t) => (yearly ? t.date.slice(0, 4) === year : monthOf(t.date) === period.value));
  const body = { daily, calendar, weekly, monthly }[view.tab](m, shown, redraw);
  return { actions, month: monthNav(redraw, yearly ? 12 : 1, yearly ? year : undefined),
    tabs: tabs('View', [['daily', 'Daily'], ['calendar', 'Calendar'], ['weekly', 'Weekly'], ['monthly', 'Monthly']], view.tab, (v) => { view.tab = v; redraw(); }),
    body: swipe(h('div', { class: 'ledger beside' }, h('div', { class: 'summary' }, flowTotals(shown, m), budgetLeft(m), billsDue(m), notices(m)), body), redraw, yearly ? 12 : 1) };
}

const welcome = () => h('div', { class: 'welcome' }, h('h2', {}, 'Start With a Card or Account'),
  h('p', {}, 'Cards track miles, caps and due dates. Accounts track your bank, cash and e-wallet balances.'),
  h('div', { class: 'row' }, button('Add Card', () => openCard(), 'primary'), button('Add Account', () => openAccount())),
  h(
    'p',
    { class: 'hint' },
    'On iPhone or iPad, add this app to your Home Screen before entering anything. Data is saved only on this device. To bring data from another device, import a backup under More. To bring in past spending from Money Manager, use Import Entries there.'
  ));

/** What's left of the month's budget. Opens the budgets in Stats. */
function budgetLeft(m) {
  const limit = m.budgets.find((b) => b.category === '_total')?.limitCents; if (!limit || view.tab === 'monthly') return null;
  const { spent } = flow(m.txns.filter((t) => monthOf(t.date) === period.value)); const over = spent > limit;
  return h('a', { class: 'budget-left', href: '#stats', onclick: showBudget }, h(
    'span',
    { class: 'between' },
    h('strong', { class: `num ${over ? 'warn' : ''}` }, over ? `${money(spent - limit)} over budget` : `${money(limit - spent)} left in budget`),
    h('span', { class: 'num muted' }, `of ${money(limit)}`)
  ),
    bar(spent / limit, 'Monthly budget used', over ? 'over' : ''));
}
/** Bills to pay now or within a week. Each one opens its payment, and goes once it's paid. */
function billsDue(m) {
  const { ready, upcoming } = billsToPay(m.cards); const soon = addDays(m.today, 7);
  return [...ready, ...upcoming.filter((b) => !b.statement.open && b.statement.dueDate <= soon)].map(({ card, statement: s }) => h('button', {
    type: 'button',
    class: `pay-bill ${s.status === 'overdue' ? 'late' : ''}`,
    onclick: () => openTxn(null, payPreset(card, s))
  },
    h('span', { class: 'grow' }, h('strong', {}, `Pay ${card.name}`), dueText(s, m.today)), h('span', { class: 'num' }, money(s.remainingCents)), icon('right')));
}

const notices = (m) => [...chaseNotices(m),
  backupDue(store.state, store.meta) && h('div', { class: 'notice' }, h('span', { class: 'grow' }, 'No backup for over a week'), button('Back Up', exportBackup, 'small'))];

const addFirst = (m) => empty(m.txns.length ? 'Nothing recorded in this period.' : 'Nothing recorded yet.', button('Add Entry', () => openTxn(), 'primary'));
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
  return [h('div', {}, h('div', { class: 'calendar' }, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => h('span', { class: 'dow' }, x)),
    weeksOf(period.value).flatMap(([from]) => [0, 1, 2, 3, 4, 5, 6].map((n) => cell(addDays(from, n)))))),
  list.length ? dayGroups(list, m) : h('p', { class: 'muted section' }, `Nothing recorded on ${showDay(day)}.`), h(
    'div',
    { class: 'toolbar' },
    button('Add Entry for This Day', () => openTxn(null, { date: day }))
  )];
}

const sums = (txns) => {
  const f = flow(txns);
  return !f.income && !f.spent ? h('span', { class: 'num muted' }, money(0)) : h(
    'span',
    { class: 'sums num' },
    h('span', { class: f.income ? 'in' : 'muted' }, money(f.income)),
    h('span', { class: f.spent ? 'out' : 'muted' }, money(f.spent)),
    h('small', {}, money(f.net))
  );
};

function weekly(m) {
  const all = weeksOf(period.value).reverse().map(([from, to]) => ({ from, to, list: m.txns.filter((t) => t.date >= from && t.date <= to) }));
  // Weeks that haven't started only matter if something is already in them.
  const begun = all.filter((w) => w.from <= m.today || w.list.length); const weeks = begun.length ? begun : all;
  return h('div', { class: 'list section' }, weeks.map(({ from, to, list }) => h('details', { class: 'week' },
    h('summary', { class: 'item' }, h('span', { class: 'grow' }, `${Number(from.slice(8))} ${showMonthShort(monthOf(from))} – ${Number(to.slice(8))} ${showMonthShort(monthOf(to))}`), sums(list)),
    list.length ? dayGroups(list, m) : h('p', { class: 'muted' }, 'Nothing recorded this week.'))));
}

function monthly(m, shown, redraw) {
  const year = period.value.slice(0, 4);
  const last = year === m.today.slice(0, 4) ? monthOf(m.today) : `${year}-12`;
  const months = []; for (let x = last; x.slice(0, 4) === year; x = addMonths(x, -1)) months.push(x);
  const later = shown.some((t) => monthOf(t.date) > last) ? [...new Set(shown.map((t) => monthOf(t.date)).filter((x) => x > last))].sort().reverse() : [];
  return h('ul', { class: 'list section' }, [...later, ...months].map((x) => h('li', {}, h('button', {
    type: 'button',
    class: 'item',
    onclick: () => { period.month = x; view.tab = 'daily'; redraw(); }
  },
    h('strong', { class: 'grow' }, showMonth(x).split(' ')[0]), sums(shown.filter((t) => monthOf(t.date) === x))))));
}

function search(m) {
  for (const k of ['account', 'category']) if (view[k] && !(k === 'account' ? [...m.cards, ...m.accounts, ...m.debits, ...m.people, ...m.closed].some((a) => a.id === view[k]) : m.book.get(view[k]))) view[k] = '';
  const out = h('div', { class: 'ledger' });
  let limit = PAGE;
  const draw = () => {
    const q = view.text.trim().toLowerCase().replace(/^s?\$\s*/, '');
    const rows = m.txns.filter((t) => (!view.account || t.accountId === view.account || t.toId === view.account || t.split?.people.some((p) => p.id === view.account))
      && (!view.category || t.category === view.category || (t.category && m.book.root(t.category) === view.category))
      && (!q || `${title(t, m)} ${t.note || ''} ${m.name(t.accountId)} ${t.category ? m.book.fullName(t.category) : ''} ${(Math.abs(t.amountCents) / 100).toFixed(2)} ${plain(Math.abs(t.amountCents))}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
    out.replaceChildren(h('p', { class: 'muted' }, `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`), rows.length ? flowTotals(rows, m) : empty('No entries match.'),
      ...dayGroups(rows.slice(0, limit), m, { withMonth: true }), ...(rows.length > limit ? [button('Show More', () => { limit += PAGE; draw(); }, 'wide')] : []));
  };
  const pick = (key, options, label) => select(options, view[key], { 'aria-label': label, onchange: (e) => { view[key] = e.target.value; limit = PAGE; draw(); } });
  draw();
  return [h('div', { class: 'filters' },
    input({ type: 'search', placeholder: 'Search all months', 'aria-label': 'Search entries', value: view.text, oninput: (e) => { view.text = e.target.value; limit = PAGE; draw(); } }),
    pick(
      'category',
      [
        ['', 'All Categories'],
        ...[
          ...m.book.top('expense', true),
          ...m.book.top('income', true)
        ].flatMap((c) => [c, ...m.book.children(c.id, true)]).map((c) => [c.id, m.book.fullName(c.id)])
      ],
      'Category'
    ),
    pick(
      'account',
      [
        ['', 'All Cards and Accounts'],
        ...m.cards.map((c) => [c.id, c.name]),
        ...[...m.debits, ...m.accounts, ...m.people].map((a) => [a.id, a.name]),
        ...m.closed.map((a) => [a.id, `${a.name} (closed)`])
      ],
      'Card, account or friend'
    )), out];
}
