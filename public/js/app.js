import { h, icon, iconButton, toast } from './ui.js';
import { store, addDueEntries } from './model.js';
import { today } from './domain/dates.js';
import { transactions } from './views/transactions.js';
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
const top = { title: document.getElementById('title'), back: document.getElementById('back'), actions: document.getElementById('actions'), small: document.getElementById('bar-title') };

nav.append(...Object.entries(TABS).map(([id, [name]]) => h('a', { href: `#${id}`, 'data-id': id }, icon(id), h('span', {}, name))));
document.getElementById('add').append(icon('plus'), h('span', {}, 'Add Entry'));
document.getElementById('add').addEventListener('click', () => openTxn());

function route() {
  const [name, arg = ''] = location.hash.slice(1).split('/');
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
  top.title.textContent = name; top.small.textContent = name;
  // Screens opened from a tab use the small title in the bar, as iPhone apps do.
  document.body.classList.toggle('inner', !!view.back);
  top.back.replaceChildren(...(view.back ? [iconButton('left', `Back to ${TABS[view.back]?.[0] || 'card'}`, () => { location.hash = view.back; })] : []));
  top.actions.replaceChildren(...(view.actions || []));
  for (const a of nav.children) { if (a.dataset.id === (view.tab || view.back || id)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  main.replaceChildren(...[view.body].flat(Infinity).filter(Boolean));
  if (key) main.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}
function catchUp() { try { addDueEntries(); } catch (e) { toast(e.message); } }

let day = today();
// Opening a screen slides it in, going back slides it out, and changing tab is instant. Going back returns to where you were.
const places = new Map(); let here = location.hash; const depth = () => { const { id } = route(); return id === 'statements' ? 2 : Object.hasOwn(PAGES, id) ? 1 : 0; }; let level = depth();
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let lastY = 0;
window.addEventListener('scroll', () => { lastY = window.scrollY; }, { passive: true });
window.addEventListener('hashchange', () => {
  places.set(here, lastY); const was = level; level = depth(); here = location.hash;
  const show = () => { render(); window.scrollTo(0, level < was ? places.get(here) || 0 : 0); };
  if (level === was || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { show(); return; }
  document.documentElement.dataset.move = level > was ? 'in' : 'out';
  document.startViewTransition(show).finished.finally(() => { delete document.documentElement.dataset.move; });
});
// The large title moves up into the bar as you scroll.
new IntersectionObserver(([e]) => document.body.classList.toggle('scrolled', !e.isIntersecting), { rootMargin: '-52px 0px 0px 0px' }).observe(top.title);
window.addEventListener('storage', (e) => { if (store.isOurs(e.key)) store.refresh(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && day !== today()) { day = today(); catchUp(); render(); } });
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
