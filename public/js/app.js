import { h, icon, toast, warn, setTextSize, usingKeys, openDialog, dismiss } from './ui.js';
import { store, addDueEntries } from './model.js';
import { setLook } from './theme.js';
import { today, showDayMonth, showDayNumbers } from './domain/dates.js';
import { transactions, leaveSearch } from './views/transactions.js';
import { stats, category } from './views/stats.js';
import { accounts, account } from './views/accounts.js';
import { miles, cardPage, statementsPage } from './views/cards.js';
import { more, exportDamaged } from './views/settings.js';
import { categories, favourites, repeats } from './views/manage.js';
import { finder } from './views/finder.js';
import { importPage } from './views/import.js';
import { openTxn } from './views/txn-form.js';

const TABS = { transactions: ['Transactions', transactions], stats: ['Stats', stats], accounts: ['Accounts', accounts], miles: ['Miles', miles], more: ['More', more] };
/** Screens reached from a tab. Each names the tab it belongs to. */
const PAGES = { account, card: cardPage, statements: statementsPage, category, categories, favourites, repeats, finder, import: importPage };
// Links from before the redesign, kept for bookmarks.
const MOVED = { home: 'transactions', expenses: 'transactions', cards: 'miles', budget: 'stats', settings: 'more' };
const main = document.getElementById('main');
const nav = document.getElementById('nav');
const top = { title: document.getElementById('title'), back: document.getElementById('back'), actions: document.getElementById('actions'), month: document.getElementById('month'), tabs: document.getElementById('tabs') };

nav.append(...Object.entries(TABS).map(([id, [name]]) => h('a', { href: `#${id}`, 'data-id': id, 'data-word': name }, icon(id), id === 'transactions' && h('span', { class: 'date' }), h('span', {}, name))));
/** On a phone the first tab shows today's date, which is short enough to read at any size. */
function dateTab() { const a = nav.firstElementChild; a.querySelector('.date').textContent = a.dataset.word = showDayNumbers(day); a.setAttribute('aria-label', `Transactions, ${showDayMonth(day)}`); }
document.getElementById('add').append(icon('plus'), h('span', {}, 'Add Entry'));
document.getElementById('add').addEventListener('click', () => openTxn());

// Tapping the Transactions tab always shows the transactions, even from a search.
nav.addEventListener('click', (e) => { if (e.target.closest('a')?.dataset.id === 'transactions') { leaveSearch(); if (route().id === 'transactions') render(); } });
// The heading is rebuilt with each screen, so month changes are announced from a place that stays.
const live = h('div', { class: 'sr', 'aria-live': 'polite' }); document.body.append(live);

function route(hash = location.hash) {
  const [name, arg = ''] = hash.slice(1).split('/');
  const id = MOVED[name] || name;
  let value = ''; try { value = decodeURIComponent(arg); } catch { /* badly formed link */ }
  return Object.hasOwn(TABS, id) || Object.hasOwn(PAGES, id) ? { id, value } : { id: 'transactions', value: '' };
}
function render() {
  const { id, value } = route();
  const out = (TABS[id]?.[1] || PAGES[id])(render, value);
  const view = Array.isArray(out) || out instanceof Node ? { body: out } : out;
  const name = view.title || TABS[id][0];
  const key = document.activeElement?.dataset?.key;
  document.title = `${name} · Miles & Money`;
  top.title.textContent = name;
  // Where the month or the page itself is the heading, the screen's own name is still there for screen readers.
  top.title.classList.toggle('sr', !!view.month || !!view.headed);
  // A screen you can go back from has its name on a line of its own, under the way back.
  const bar = top.back.parentElement; if (!!view.back !== (top.title.parentElement !== bar)) { if (view.back) bar.after(top.title); else top.back.after(top.title); }
  top.month.replaceChildren(...(view.month ? [view.month] : [])); top.tabs.replaceChildren(...(view.tabs ? [view.tabs] : []));
  const backName = view.backName || TABS[view.back]?.[0] || 'Card';
  top.back.replaceChildren(...(view.back ? [h('button', { type: 'button', class: 'btn quiet back', 'aria-label': `Back to ${backName}`, onclick: () => goBack(view.back) }, icon('left'), h('span', {}, backName))] : []));
  top.actions.replaceChildren(...(view.actions || []));
  for (const a of nav.children) { if (a.dataset.id === (view.tab || view.back || id)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  main.replaceChildren(...[view.body].flat(Infinity).filter(Boolean));
  const month = document.querySelector('.month-nav h2')?.textContent || ''; if (live.textContent !== month) live.textContent = month;
  // Only for keyboards: an iPhone opens a dropdown again when it's given focus.
  if (key && usingKeys()) document.querySelector(`.page [data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}
function catchUp() { try { addDueEntries(); } catch (e) { warn(e.message); } }

let day = today(); dateTab();
/** Moves the app on when the date changes, on coming back to it or if it's left open overnight. */
function newDay() { if (document.hidden || day === today()) return; day = today(); dateTab(); catchUp(); render(); }
// Each step in the history remembers the screen before it. Back returns there if it's the one wanted, so swiping back later can't reopen this screen.
let tappedBack = false;
function goBack(to) {
  const from = history.state?.from; const [a, b] = [from != null && route(from), route(`#${to}`)];
  if (a && a.id === b.id && a.value === b.value) { tappedBack = true; history.back(); } else location.hash = to;
}
// Opening a screen slides it in, going back slides it out, and changing tab is instant. Going back returns to where you were.
const places = new Map(); let here = location.hash; const depth = () => { const { id } = route(); return id === 'statements' ? 2 : Object.hasOwn(PAGES, id) ? 1 : 0; }; let level = depth();
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
// Steps are numbered, to tell how far back or forward someone went.
let step = history.state?.step ?? 0; let returning = false;
if (history.state?.step == null) history.replaceState({ ...history.state, seen: true, step }, '');
let lastY = 0;
window.addEventListener('scroll', () => { lastY = window.scrollY; }, { passive: true });
window.addEventListener('hashchange', () => {
  if (returning) { returning = false; return; }
  // Going back with a form open closes the form, and stays on the screen it was opened from.
  const went = (history.state?.step ?? step) - step; const form = went && !tappedBack && openDialog();
  if (form) { returning = true; history.go(-went); dismiss(form); return; }
  // A step without a note is new. Otherwise the phone or browser went back or forward, and an iPhone has already slid the page itself.
  const swiped = !!history.state?.seen && !tappedBack; tappedBack = false;
  if (!history.state?.seen) history.replaceState({ seen: true, from: here, step: step + 1 }, '');
  step = history.state.step ?? step; places.set(here, lastY); const was = level; level = depth(); here = location.hash;
  const show = () => { render(); window.scrollTo(0, swiped || level < was ? places.get(here) || 0 : 0); };
  if (swiped || level === was || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { show(); return; }
  document.documentElement.dataset.move = level > was ? 'in' : 'out';
  document.startViewTransition(show).finished.finally(() => { delete document.documentElement.dataset.move; });
});
window.addEventListener('storage', (e) => { if (store.isOurs(e.key)) store.refresh(); });
// iPhones only show a button being pressed if the page listens for touches.
document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('visibilitychange', newDay); setInterval(newDay, 30000);
setTextSize(store.meta.size);
setLook(store.meta);
catchUp();
store.subscribe(render);
render();

if (store.damaged) toast('Saved data on this device couldn’t be read. Save a copy of it.', { label: 'Save Copy', run: exportDamaged, sticky: true });
// Ask the browser not to clear this data when space runs low. It may decline.
navigator.storage?.persist?.().catch(() => {});

if ('serviceWorker' in navigator) {
  let hadWorker = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker && !reloading) { reloading = true; location.reload(); } hadWorker = true; });
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const offer = (w) => toast('An update is ready.', { label: 'Update', run: () => w.postMessage('activate'), sticky: true });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
