import { h, icon, toast } from './ui.js';
import { store } from './model.js';
import { today } from './domain/dates.js';
import { home } from './views/home.js';
import { expenses } from './views/expenses.js';
import { cards } from './views/cards.js';
import { accounts } from './views/accounts.js';
import { budget } from './views/budget.js';
import { settings, exportDamaged } from './views/settings.js';
import { openTxn } from './views/txn-form.js';

const VIEWS = { home: ['Home', home], expenses: ['Expenses', expenses], cards: ['Cards', cards], accounts: ['Accounts', accounts], budget: ['Budget', budget], settings: ['Settings', settings] };
const main = document.getElementById('main');
const nav = document.getElementById('nav');
const current = () => (Object.hasOwn(VIEWS, location.hash.slice(1)) ? location.hash.slice(1) : 'home');

nav.append(...Object.entries(VIEWS).map(([id, [name]]) => h('a', { href: `#${id}`, 'data-id': id }, icon(id), h('span', {}, name))));
document.getElementById('add').append(icon('plus'), h('span', {}, 'Add entry'));
document.getElementById('add').addEventListener('click', () => openTxn());
document.getElementById('gear').append(icon('settings'));

function render() {
  const id = current();
  const [name, view] = VIEWS[id];
  document.title = `${name} · Miles & Money`;
  document.getElementById('title').textContent = name;
  for (const a of nav.children) { if (a.dataset.id === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  main.replaceChildren(...[view(render)].flat(Infinity).filter(Boolean));
}
let day = today();
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
window.addEventListener('storage', (e) => { if (store.isOurs(e.key)) store.refresh(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && day !== today()) { day = today(); render(); } });
store.subscribe(render);
render();

if (store.damaged) toast('Saved data on this device couldn’t be read. A copy has been kept.', { label: 'Save copy', run: exportDamaged, sticky: true });
// Ask the browser not to clear this data when space runs low. It may decline.
navigator.storage?.persist?.().catch(() => {});

if ('serviceWorker' in navigator) {
  const hadWorker = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const offer = (w) => toast('An update is ready.', { label: 'Update', run: () => w.postMessage('activate'), sticky: true });
    if (reg.waiting && hadWorker) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
