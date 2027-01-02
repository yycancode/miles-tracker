// Saves the app's files for offline use. `npm run stamp` rewrites the next two lines after any change.
const VERSION = 'app-29190ca37b69';
const FILES = ["/cards/citi-pm.jpg","/cards/citi-rewards.jpg","/cards/hsbc-revo.jpg","/cards/uob-ladys-solitaire.jpg","/cards/uob-ladys.jpg","/cards/uob-prvi.jpg","/cards/uob-pv.jpg","/icons/180.png","/icons/192.png","/icons/512.png","/","/js/app.js","/js/backup.js","/js/domain/calc.js","/js/domain/categories.js","/js/domain/colour.js","/js/domain/csv.js","/js/domain/cycles.js","/js/domain/dates.js","/js/domain/finder.js","/js/domain/import.js","/js/domain/ledger.js","/js/domain/miles.js","/js/domain/money.js","/js/domain/order.js","/js/domain/repeats.js","/js/domain/split.js","/js/early.js","/js/icons.js","/js/model.js","/js/places.js","/js/presets.js","/js/store.js","/js/theme.js","/js/ui.js","/js/views/accounts.js","/js/views/bills.js","/js/views/budget.js","/js/views/cards.js","/js/views/finder.js","/js/views/import.js","/js/views/manage.js","/js/views/people.js","/js/views/settings.js","/js/views/shared.js","/js/views/split.js","/js/views/stats.js","/js/views/transactions.js","/js/views/txn-form.js","/js/xlsx.js","/manifest.webmanifest","/styles.css"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? '/' : url.pathname;
  e.respondWith(caches.open(VERSION).then((c) => c.match(key)).then((hit) => hit || fetch(e.request)));
});
