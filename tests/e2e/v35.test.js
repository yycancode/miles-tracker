// Version 3.5: what the review of Add Entry found.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

const open = (app) => app.run(`document.getElementById('add').click(); await tick();`);
const cancel = (app) => app.run(`btn('Cancel').click(); await tick(); document.querySelectorAll('.toast').forEach((x) => x.remove());`);
const press = (app, keys) => app.run(`for (const k of ${JSON.stringify([...keys])}) btn(k).click(); await tick();`);
const last = (app) => app.run(`return JSON.parse(localStorage['mmt.data']).txns.filter((x) => !x.deleted).at(-1)`);
const SEEN = `const seen = (q) => { const e = typeof q === 'string' ? top().querySelector(q) : q; if (!e?.checkVisibility({ visibilityProperty: true })) return false; const r = e.getBoundingClientRect(); const at = document.elementFromPoint((Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2, (r.top + r.bottom) / 2); return !!at && (e.contains(at) || at.contains(e)); };`;

test('how you paid has its own button, and the cards stay in view while choosing', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await open(app); await press(app, '100'); await app.run(`choose('Department'); await tick();`);
  assert.deepEqual(await app.run(`return [top().querySelector('.method-button').textContent, top().querySelector('.details-button').textContent]`), ['Tap', 'Today']);
  const keypad = await app.run(`return top().querySelector('.dock').getBoundingClientRect().top`);
  await app.run(`top().querySelector('.method-button').click(); await tick();`); await app.shot('v35-method');
  assert.deepEqual(await app.run(`${SEEN} return [seen('.pay'), seen(top().querySelector('[name=method][value=online]').parentElement), seen('.key'), top().querySelector('.method-button').getAttribute('aria-expanded')]`), [true, true, false, 'true']);
  assert.equal(await app.run(`return top().querySelector('.dock').getBoundingClientRect().top`), keypad, 'nothing moves');
  await app.run(`document.dispatchEvent(new PointerEvent('pointerdown')); top().querySelector('[name=method][value=online]').click(); await tick();`);
  assert.deepEqual(await app.run(`${SEEN} return [top().querySelector('.method-button').textContent, seen('.key'), [...top().querySelectorAll('.pay')].find((x) => x.getAttribute('aria-label').startsWith('Citi')).getAttribute('aria-label')]`), ['Online', true, 'Citi Rewards Mastercard, Est. 400 miles']);
  // Accounts that aren't cards have nothing to choose.
  assert.equal(await app.run(`choose('Cash'); await tick(); return !!top().querySelector('.method-button')`), false);
  assert.deepEqual(app.errors, []);
}));

test('a suggested merchant fills in only what you haven’t chosen', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '20', { merchant: 'Uniqlo', category: 'Department', how: 'online', payWith: 'UOB Preferred' });
  const pick = `set('Merchant', 'uni'); await tick(); btn('Uniqlo').click(); await tick(); return [top().querySelector('.pay[aria-pressed=true]').getAttribute('aria-label').split(',')[0], top().querySelector('.cat-key[aria-pressed=true]')?.getAttribute('aria-label'), top().querySelector('.method-button').textContent]`;
  await open(app); assert.deepEqual(await app.run(`choose('Citi'); await tick(); ${pick}`), ['Citi Rewards Mastercard', 'Department Stores & Clothing', 'Online']); await cancel(app);
  await open(app); assert.deepEqual(await app.run(`top().querySelector('[name=method][value=card]').click(); choose('Dining'); await tick(); ${pick}`), ['UOB Preferred Visa', 'Dining', 'Card']); await cancel(app);
  assert.deepEqual(app.errors, []);
}));

test('every card keeps its name, and one that has used its bonus says so', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '590', { category: 'Dining' });
  await open(app); const before = await app.run(`return top().querySelector('.quick').getBoundingClientRect().top`);
  await press(app, '50'); await app.run(`choose('Dining'); choose('Citi'); await tick();`);
  const shown = await app.run(`return [...top().querySelectorAll('.pay')].slice(0, 3).map((x) => x.innerText.replace(/\\s+/g, ' ').trim())`);
  for (const name of ['UOB Preferred', 'UOB PRVI Miles', 'Citi Rewards']) assert.ok(shown.some((x) => x.includes(name) && /Est\. [\d,]+ miles/.test(x)), shown.join(' | '));
  assert.equal(await app.run(`return top().querySelector('.quick').getBoundingClientRect().top`), before, 'typing moves nothing');
  const uob = `[...top().querySelectorAll('.pay')].find((x) => x.getAttribute('aria-label').startsWith('UOB Preferred'))`;
  assert.match(await app.run(`return ${uob}.getAttribute('aria-label')`), /Part Bonus/);
  await press(app, '0'); await app.run(`btn('Cancel').click(); await tick();`); await addExpense(app, '20', { category: 'Dining' });
  await open(app); await press(app, '50'); await app.run(`choose('Dining'); await tick();`); await app.shot('v35-bonus-used');
  assert.match(await app.run(`return ${uob}.innerText + ${uob}.getAttribute('aria-label')`), /Bonus Used Up[\s\S]*Bonus Used Up/);
  assert.deepEqual(app.errors, []);
}));

test('messages say what was saved, can be undone, and never cover the keypad', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await open(app); await press(app, '5'); await app.run(`choose('Dining'); btn('Save').click(); await tick();`);
  const words = `return document.querySelector('.toast span')?.textContent`;
  assert.equal(await app.run(words), 'S$5.00 saved, UOB Preferred Visa');
  assert.equal(await app.run(`document.querySelector('.toast button').click(); await tick(); return JSON.parse(localStorage['mmt.data']).txns.filter((x) => !x.deleted).length`), 0);
  // Save and Add: the message is on top of the new form, clear of the keys, and its button works.
  await open(app); await press(app, '7'); await app.run(`choose('Dining'); btn('Save and Add').click(); await tick();`); await app.sleep(500); await app.shot('v35-save-and-add');
  assert.deepEqual(await app.run(`${SEEN} const t = document.querySelector('.toast').getBoundingClientRect(); return [top().querySelector('.amount').value, seen(document.querySelector('.toast')), t.bottom < top().querySelector('.dock').getBoundingClientRect().top]`), ['', true, true]);
  await press(app, '8'); assert.equal(await app.run(`const b = document.querySelector('.toast button'); const r = b.getBoundingClientRect(); document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2).click(); await tick(); return JSON.parse(localStorage['mmt.data']).txns.filter((x) => !x.deleted).length`), 0);
  // Without a category it says so, and offers to choose one.
  await app.run(`btn('Save').click(); await tick();`); assert.equal(await app.run(words), 'S$8.00 saved with no category');
  await app.run(`document.querySelector('.toast button').click(); await tick();`);
  assert.deepEqual(await app.run(`return [document.querySelector('.toast') === null, top().querySelector('h2').textContent, top().querySelector('.amount').value]`), [true, 'Edit Entry', '8.00']);
  await app.run(`choose('Groceries'); btn('Save').click(); await tick();`); assert.equal((await last(app)).category, 'groceries');
  assert.deepEqual(app.errors, []);
}));

test('amounts: typing slips are prevented, and what’s wrong is said beside the amount without moving anything', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await open(app); const at = () => app.run(`return top().querySelector('.pay').getBoundingClientRect().top`); const before = await at();
  const note = `return [...top().querySelectorAll('.error')].map((x) => x.textContent).join('')`;
  await app.run(`btn('Save').click(); await tick();`); await app.shot('v35-no-amount');
  assert.equal(await app.run(note), 'Enter an amount, such as 12.50.'); assert.equal(await at(), before);
  assert.equal(await app.run(`return top().querySelector('.amount').getAttribute('aria-invalid')`), 'true');
  await press(app, '5..5+'); assert.deepEqual([await app.run(note), await app.run(`return top().querySelector('.amount').value`)], ['', '5.5+']);
  assert.match(await app.run(`return top().querySelector('.pay').innerText`), /Est\. 20 miles/, 'miles follow what’s typed so far');
  await app.run(`set(top().querySelector('.amount'), '5..5'); btn('Save').click(); await tick();`); assert.equal(await app.run(note), 'Check the amount. Try 12.50 or 10+2.50.');
  await app.run(`set(top().querySelector('.amount'), ''); btn('Split').click(); await tick();`); assert.equal(await app.run(note), 'Enter the amount first.'); assert.equal(await app.run(`return document.querySelectorAll('.toast').length`), 0);
  await press(app, '12.5+'); await app.run(`choose('Dining'); btn('Save').click(); await tick();`); assert.equal((await last(app)).amountCents, 1250);
  // Each key is read out.
  await open(app); await press(app, '64'); assert.equal(await app.run(`return top().querySelector('.sr[aria-live]').textContent`), '64');
  assert.deepEqual(app.errors, []);
}));

test('an unfinished entry comes back after the app restarts, and only then', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await open(app); await press(app, '8'); await app.run(`set('Merchant', 'Kopi'); choose('Dining'); choose('Citi'); top().querySelector('[name=method][value=online]').click(); set('Note', 'with Ben'); await tick();`);
  await app.reload(); await open(app);
  const form = `return [top().querySelector('.amount').value, ctl('Merchant').value, top().querySelector('.cat-key[aria-pressed=true]')?.textContent, top().querySelector('.pay[aria-pressed=true]').getAttribute('aria-label').split(',')[0], top().querySelector('.method-button').textContent, ctl('Note').value]`;
  assert.deepEqual(await app.run(form), ['8', 'Kopi', 'Dining', 'Citi Rewards Mastercard', 'Online', 'with Ben']);
  await app.shot('v35-carried-on'); await app.run(`document.querySelector('.toast button').click(); await tick();`);
  assert.deepEqual(await app.run(`return [top().querySelector('h2').textContent, top().querySelector('.amount').value, ctl('Merchant').value]`), ['Add Entry', '', '']);
  // Cancelling, or saving, leaves nothing behind.
  await press(app, '9'); await cancel(app); await app.reload(); await open(app); assert.equal(await app.run(`return top().querySelector('.amount').value`), '');
  await press(app, '9'); await app.run(`btn('Save and Add').click(); await tick();`); await app.reload(); await open(app); assert.equal(await app.run(`return top().querySelector('.amount').value`), '');
  // An old one is left alone, and it's never part of a backup.
  await press(app, '3'); await app.run(`const d = JSON.parse(localStorage['mmt.draft']); d.at -= 2 * 86400000; localStorage['mmt.draft'] = JSON.stringify(d);`); await app.reload(); await open(app); assert.equal(await app.run(`return top().querySelector('.amount').value`), '');
  assert.equal(await app.run(`return localStorage['mmt.data'].includes('Kopi')`), false);
  assert.deepEqual(app.errors, []);
}));

test('going back closes a form first, and asks if something was typed', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.go('accounts'); await app.go('miles'); const dialogs = `return [location.hash, document.getElementById('title').textContent, [...document.querySelectorAll('dialog[open]')].map((x) => x.getAttribute('aria-label')).join()]`;
  const back = async () => { await app.run('history.back()'); await app.sleep(300); return app.run(dialogs); };
  await open(app); assert.deepEqual(await back(), ['#miles', 'Miles', '']);
  await open(app); await press(app, '5'); assert.deepEqual(await back(), ['#miles', 'Miles', 'Add Entry,Discard your changes?']);
  await app.run(`btn('Discard').click(); await tick(); await tick();`); assert.deepEqual(await app.run(dialogs), ['#miles', 'Miles', '']);
  assert.deepEqual(await back(), ['#accounts', 'Accounts', ''], 'and then it goes back as usual');
  assert.deepEqual(app.errors, []);
}));

test('favourites are named, and ready to tap until you start typing', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await open(app); assert.equal(await app.run(`${SEEN} return seen('.favs')`), false);
  await press(app, '4'); await app.run(`set('Merchant', 'Kopi'); choose('Dining'); btn('Save as Favourite').click(); btn('Cancel').click(); await tick();`);
  await open(app); await app.shot('v35-favourites'); const dock = `return top().querySelector('.dock').getBoundingClientRect().top`; const at = await app.run(dock);
  assert.deepEqual(await app.run(`${SEEN} return [seen('.favs'), top().querySelector('header').lastElementChild.textContent]`), [true, 'Favourites']);
  await press(app, '6'); assert.equal(await app.run(`${SEEN} return seen('.favs')`), false); assert.equal(await app.run(dock), at); await cancel(app);
  await open(app); await app.run(`top().querySelector('.favs button').click(); await tick();`); assert.deepEqual(await app.run(`return [top().querySelector('.amount').value, ctl('Merchant').value]`), ['4.00', 'Kopi']);
  assert.deepEqual(app.errors, []);
}));

test('every category is one tap away in a grid, and long names fit their tile', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await open(app); await app.run(`btn('All').click(); await tick();`); await app.shot('v35-all-categories');
  assert.deepEqual(await app.run(`${SEEN} const g = top().querySelector('.all-categories'); return [g.querySelectorAll('.cat-key').length, seen('.key'), seen('.pay')]`), [25, false, true]);
  await app.run(`[...top().querySelectorAll('.all-categories .cat-key')].find((x) => x.textContent === 'Insurance').click(); await tick();`);
  assert.deepEqual(await app.run(`${SEEN} const k = top().querySelector('[data-strip=category] [aria-pressed=true]'); return [k.textContent, seen(k), seen('.key')]`), ['Insurance', true, true]);
  for (const size of ['xs', '', 'xl']) assert.deepEqual(await app.run(`document.documentElement.dataset.size = '${size}'; choose('Department'); await tick(); return [...top().querySelectorAll('[data-strip=category] .cat-key')].filter((k) => { const s = k.lastElementChild; return s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1; }).map((k) => k.textContent)`), [], size);
  assert.deepEqual(app.errors, []);
}));

test('a transfer waits for you to say where it goes, and can fill in what’s owed', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '64', { category: 'Dining' }); await open(app); await app.run(`top().querySelector('[name=type][value=transfer]').click(); await tick();`);
  assert.equal(await app.run(`return top().querySelectorAll('[data-strip=to] [aria-pressed=true]').length`), 0);
  await app.run(`choose('UOB Preferred'); await tick(); btn('S$64.00 owed').click(); await tick();`); await app.shot('v35-transfer'); assert.equal(await app.run(`return top().querySelector('.amount').value`), '64.00');
  await app.run(`btn('Save').click(); await tick();`); assert.equal(await app.run(`return document.querySelector('.toast span').textContent`), 'S$64.00 sent to UOB Preferred Visa');
  assert.deepEqual(app.errors, []);
}));

test('a keyboard reaches Merchant in a few presses, with arrow keys inside each row', { timeout: 60000 }, () => withApp(async (app) => {
  await app.size(1440, 900, false); await addAccountsAndCards(app); await open(app); let n = 0;
  while (n < 40 && !await app.run(`return document.activeElement.getAttribute('aria-label') === 'Merchant'`)) { await app.key('Tab'); n++; }
  assert.ok(n <= 6, `${n} presses`);
  for (let i = 0; i < 10 && !await app.run(`return document.activeElement.textContent === 'Save'`); i++) { await app.key('Tab'); n++; }
  assert.ok(n <= 13, `${n} presses to Save`);
  await app.run(`top().querySelector('[data-strip=category] [tabindex="0"]').focus()`); await app.run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));`);
  assert.equal(await app.run(`return document.activeElement === top().querySelectorAll('[data-strip=category] .cat-key')[1]`), true);
  await app.key('Enter'); assert.equal(await app.run(`return document.activeElement.getAttribute('aria-pressed') + document.activeElement.tabIndex`), 'true0');
  assert.deepEqual(app.errors, []);
}));

for (const sizes of [[[320, 568], [375, 667], [390, 664], [390, 844]], [[844, 390], [820, 1180], [1440, 900]]]) test(`merchant, way of paying, date and split are always in view, with the cards, from ${sizes[0].join(' by ')}`, { timeout: 90000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); const wrong = [];
  for (const [w, h] of sizes) for (const size of ['xs', '', 'xl']) {
    await app.size(w, h, w < 1000); await app.run(`document.documentElement.dataset.size = '${size}'`); await open(app); await press(app, '48'); await app.run(`choose('Dining'); await tick();`); await app.shot(`v35-${w}x${h}-${size || 'm'}`);
    const r = await app.run(`${SEEN} const q = top().querySelector('.quick'); const art = top().querySelector('.pay').firstElementChild.getBoundingClientRect(); const body = top().querySelector('.sheet-body').getBoundingClientRect();
      return { hidden: ['.quick input', '.method-button', '.details-button', '.split-button', '.key', '.amount', '.save-bar .primary'].filter((x) => !seen(x)), cardsCut: Math.round(art.bottom - body.bottom), small: [...top().querySelectorAll('button')].filter((x) => x.checkVisibility({ visibilityProperty: true }) && Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height) < 43.5).map((x) => x.textContent) }`);
    const over = await app.overflow(); if (r.hidden.length || r.cardsCut > 0 || r.small.length || over > 0) wrong.push({ at: `${w}x${h} ${size}`, over, ...r });
    await cancel(app);
  }
  assert.deepEqual(wrong, []);
  assert.deepEqual(app.errors, []);
}));

test('cancelling says so, and can be undone', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); const form = `return [top().querySelector('h2')?.textContent, top().querySelector('.amount')?.value, top().querySelector('.quick input')?.value, top().querySelector('.pay[aria-pressed=true]')?.dataset.name]`;
  const undo = () => app.run(`btn('Undo').click(); await tick(); await tick();`);
  await open(app); await press(app, '8'); await app.run(`set('Merchant', 'Kopi'); choose('Citi'); btn('Cancel').click(); await tick();`);
  assert.equal(await app.run(`return document.querySelector('.toast span').textContent`), 'Entry discarded');
  await undo(); assert.deepEqual(await app.run(form), ['Add Entry', '8', 'Kopi', 'Citi Rewards Mastercard']);
  // Still kept if the phone closes the app now, and it can be cancelled and undone again.
  await app.run(`btn('Cancel').click(); await tick();`); await undo(); await app.reload(); await open(app); assert.equal((await app.run(form))[1], '8');
  await app.run(`btn('Cancel').click(); await tick(); document.querySelectorAll('.toast').forEach((x) => x.remove());`);
  // Nothing typed, nothing said.
  await open(app); await app.run(`btn('Cancel').click(); await tick();`); assert.equal(await app.run(`return document.querySelectorAll('.toast').length`), 0);
  // Changes to a saved entry come back too, and saving still updates the same one.
  await addExpense(app, '20', { merchant: 'Shop' }); await app.go('transactions');
  await app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.includes('Shop')).click(); await tick(); set(top().querySelector('.amount'), '25'); btn('Cancel').click(); await tick();`);
  assert.equal(await app.run(`return document.querySelector('.toast span').textContent`), 'Changes discarded');
  await undo(); assert.deepEqual((await app.run(form)).slice(0, 2), ['Edit Entry', '25']); await app.run(`btn('Save').click(); await tick();`);
  const all = await app.run(`return JSON.parse(localStorage['mmt.data']).txns.filter((x) => !x.deleted).map((x) => x.amountCents)`); assert.deepEqual(all, [2500]);
  assert.deepEqual(app.errors, []);
}));

test('a wrong detail is explained under its own box, which comes into view', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await open(app); await press(app, '5');
  await app.run(`set('Posting Date', '2020-01-01'); btn('Save').click(); await tick();`); await app.shot('v35-posting-date');
  const at = (l) => app.run(`${SEEN} const box = ctl('${l}'); const e = [...top().querySelectorAll('.error')].find((x) => x.textContent); return [e?.closest('.field')?.contains(box) ?? null, seen(box), !!e && seen(e), box.getAttribute('aria-invalid'), !!e && box.getAttribute('aria-describedby').split(' ').includes(e.id)]`);
  assert.deepEqual(await at('Posting Date'), [true, true, true, 'true', true]);
  await app.run(`set('Posting Date', ''); await tick();`); assert.deepEqual((await at('Posting Date')).slice(2, 4), [false, null], 'it goes once fixed');
  await app.run(`set('Miles', 'exact'); set('Miles Earned', 'lots'); btn('Save').click(); await tick();`); assert.deepEqual(await at('Miles Earned'), [true, true, true, 'true', true]);
  await app.run(`set('Miles', 'auto'); set('Date', ''); btn('Save').click(); await tick();`); assert.deepEqual(await at('Date'), [true, true, true, 'true', true]);
  assert.deepEqual(app.errors, []);
}));

test('a problem stays until it’s dismissed, and a confirmation goes by itself', { timeout: 60000 }, () => withApp(async (app) => {
  const words = () => app.run(`return [...document.querySelectorAll('.toast span')].map((x) => x.textContent)`);
  await app.run(`const u = await import('/js/ui.js'); u.toast('All good'); await tick();`); await app.sleep(4300); assert.deepEqual(await words(), []);
  await app.run(`const u = await import('/js/ui.js'); u.attempt(() => { throw Error('Couldn’t save.'); });`); await app.sleep(4300); assert.deepEqual(await words(), ['Couldn’t save.']);
  await app.run(`btn('Dismiss').click();`); assert.deepEqual(await words(), []); assert.deepEqual(app.errors, []);
}));

test('card names fit their tile, unless two would look the same', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); const names = `return [...top().querySelectorAll('.pay')].slice(0, 3).map((x) => x.querySelector('.who').textContent).sort()`;
  await open(app); assert.deepEqual(await app.run(names), ['Citi Rewards', 'UOB PRVI Miles', 'UOB Preferred']);
  for (const size of ['xs', '', 'xl']) assert.deepEqual(await app.run(`document.documentElement.dataset.size = '${size}'; return [...top().querySelectorAll('.pay')].slice(0, 3).map((x) => x.querySelector('.who')).filter((x) => x.scrollWidth > x.clientWidth).map((x) => x.textContent)`), [], size);
  await cancel(app); await app.run(`const { store } = await import('/js/model.js'); const c = store.state.cards.find((x) => x.name.startsWith('Citi')); store.put('cards', { ...c, id: 'two', name: 'Citi Rewards Visa' }); await tick();`);
  await open(app); assert.ok((await app.run(`return [...top().querySelectorAll('.who')].map((x) => x.textContent)`)).includes('Citi Rewards Mastercard')); assert.deepEqual(app.errors, []);
}));

test('cards react while pressed, and source links are big enough to tap', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await open(app);
  const look = (q) => app.run(`const e = top().querySelector('${q}'); const s = getComputedStyle(e.querySelector('.pic, span') || e); return [s.filter, s.backgroundColor, s.opacity].join()`);
  for (const q of ['.pay:nth-child(2)', '.words label:nth-child(2)']) { const r = await app.run(`const b = top().querySelector('${q}').getBoundingClientRect(); return [b.left + b.width / 2, b.top + 20]`); const before = await look(q); await app.mouse('mousePressed', ...r); await app.sleep(200); assert.notEqual(await look(q), before, q); await app.mouse('mouseReleased', ...r); }
  await app.run(`document.querySelectorAll('dialog').forEach((x) => x.close())`); await app.go('finder');
  for (const [w, size] of [[320, 'xl'], [390, '']]) { await app.size(w, 844); await app.run(`document.documentElement.dataset.size = '${size}'`);
    assert.deepEqual(await app.run(`return [...document.querySelectorAll('.place a')].filter((x) => x.getBoundingClientRect().height < 43.5).map((x) => x.textContent)`), []); assert.ok(await app.overflow() <= 0); }
  await app.shot('v35-finder'); assert.deepEqual(app.errors, []);
}));

test('a category’s tile grows to fit its whole name on one line', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.run(`const { store } = await import('/js/model.js'); const c = store.state.categories.find((x) => x.name === 'Groceries'); store.put('categories', { ...c, name: 'Groceries, Household and Pet Supplies' }); await tick();`);
  for (const [w, h] of [[320, 568], [390, 844], [844, 390], [820, 1180]]) for (const size of ['xs', '', 'xl']) {
    await app.size(w, h); const tiles = await app.run(`document.documentElement.dataset.size = '${size}'; document.getElementById('add').click(); await tick();
      const out = [...top().querySelectorAll('[data-strip=category] .cat-key:not([aria-label="New Category"])')].map((k) => { const s = k.lastElementChild; const r = document.createRange(); r.selectNodeContents(s); return { name: k.getAttribute('aria-label'), text: s.textContent, lines: new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size, cut: s.scrollWidth > s.clientWidth + 1 || r.getBoundingClientRect().width > k.clientWidth, width: k.offsetWidth }; });
      btn('Cancel').click(); await tick(); return out`);
    assert.ok(tiles.some((t) => t.name === 'Department Stores & Clothing'));
    assert.deepEqual(tiles.filter((t) => t.text !== t.name || t.lines !== 1 || t.cut || t.width < 44), [], `${w}x${h} ${size}`); assert.ok(await app.overflow() <= 0);
  }
  assert.deepEqual(app.errors, []);
}));

test('every type of entry can repeat, and the choice is in view once the details open', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  for (const [w, h] of [[375, 553], [390, 664], [390, 844]]) for (const type of ['expense', 'income', 'transfer', 'refund']) {
    await app.size(w, h); await open(app); await app.run(`top().querySelector('[name=type][value=${type}]').click(); await tick(); top().querySelector('.details-button').click(); await tick();`); await app.sleep(50);
    const at = await app.run(`${SEEN} const e = ctl('Repeat'); return [seen(e), Math.round(ctl('Date').getBoundingClientRect().top - top().querySelector('.sheet-body').getBoundingClientRect().top)]`); assert.ok(at[0] && at[1] < 110, `${type} ${w}x${h} ${at}`); await cancel(app);
  }
  const made = {};
  for (const [type, pick] of [['income', `choose('Salary')`], ['transfer', `[...top().querySelectorAll('[data-strip=to] .pay')].find((x) => x.getAttribute('aria-label').startsWith('Cash')).click()`], ['refund', `choose('Dining')`]]) {
    await open(app); await press(app, '50'); await app.run(`top().querySelector('[name=type][value=${type}]').click(); await tick(); ${pick}; await tick(); top().querySelector('.details-button').click();
      const d = await import('/js/domain/dates.js'); set('Date', d.addDays(d.today(), -65)); set('Repeat', 'month'); btn('Save').click(); await tick();`);
    made[type] = await app.run(`const d = JSON.parse(localStorage['mmt.data']); return [document.querySelectorAll('dialog[open]').length, d.repeats.filter((x) => x.template.type === '${type}').length, d.txns.filter((x) => x.type === '${type}' && x.amountCents === 5000).length]`);
  }
  for (const type of ['income', 'transfer', 'refund']) { assert.deepEqual(made[type].slice(0, 2), [0, 1], type); assert.ok(made[type][2] >= 3, `${type} ${made[type]}`); }
  const list = await app.go('repeats'); assert.equal(list.match(/Every Month, next on/g).length, 3, list); assert.deepEqual(app.errors, []);
}));
