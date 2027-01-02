// Putting accounts in your own order, and the smallest font size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards } from './browser.js';

const heads = (app) => app.run(`return [...document.querySelectorAll('main h2')].map((x) => x.textContent)`);
const names = (app) => app.run(`return [...document.querySelectorAll('main .item strong')].map((x) => x.textContent)`);
const press = (app, label) => app.run(`document.querySelector('[aria-label="${label}"]').click(); await tick();`);

test('accounts and their groups can be put in order, which shows everywhere and lasts', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.go('accounts');
  const money = `return [...document.querySelectorAll('.totals dd')].map((x) => x.textContent)`; const before = await app.run(money);
  assert.deepEqual(await heads(app), ['Credit Cards', 'Bank and Cash']);
  // The title and both buttons each stay on one line.
  for (const w of [320, 360, 390]) for (const size of ['xs', '', 'l', 'xl']) {
    await app.size(w, 800); const broken = await app.run(`document.documentElement.dataset.size = '${size}'; await tick(); return [...document.querySelectorAll('.bar #title, #actions button')].filter((x) => { const r = document.createRange(); r.selectNodeContents(x); return new Set([...r.getClientRects()].filter((b) => b.width > 1).map((b) => Math.round((b.top + b.bottom) / 2 / 12))).size > 1; }).map((x) => x.textContent)`);
    assert.deepEqual(broken, [], `${w} ${size}`); assert.ok(await app.overflow() <= 0);
  }
  await app.size(390, 844); await app.run('delete document.documentElement.dataset.size');
  await app.run(`btn('Reorder').click(); await tick();`);
  assert.equal(await app.run(`return document.querySelector('[aria-label="Move Credit Cards up"]').disabled && document.querySelector('[aria-label="Move Bank and Cash down"]').disabled`), true);
  await press(app, 'Move Bank and Cash up'); await press(app, 'Move Cash up'); await press(app, 'Move UOB PRVI Miles up'); await press(app, 'Move UOB PRVI Miles up');
  const want = ['Cash', 'Test <b>Bank</b>', 'UOB PRVI Miles', 'UOB Preferred Visa', 'Citi Rewards Mastercard'];
  assert.deepEqual(await heads(app), ['Bank and Cash', 'Credit Cards']); assert.deepEqual(await names(app), want);
  for (const [w, size] of [[320, 'xl'], [320, ''], [390, 'xl'], [390, 'xs'], [820, '']]) {
    await app.size(w, 800); await app.run(`document.documentElement.dataset.size = '${size}'; await tick();`); assert.ok(await app.overflow() <= 0, `${w} ${size}`);
    assert.ok(await app.run(`return Math.min(...[...document.querySelectorAll('main .icon-btn')].flatMap((b) => { const r = b.getBoundingClientRect(); return [r.width, r.height]; }))`) >= 44);
  }
  await app.size(390, 844); await app.run(`delete document.documentElement.dataset.size; btn('Done').click(); await tick();`);
  assert.deepEqual(await app.run(money), before); assert.equal(await app.run(`return document.querySelectorAll('main .icon-btn').length`), 0);
  // Only the order is added to what's saved.
  assert.ok(await app.run(`return JSON.parse(localStorage['mmt.data']).cards.every((c) => !('owed' in c) && !('earned' in c)) && JSON.parse(localStorage['mmt.data']).accounts.every((a) => !('balance' in a))`));

  // Editing keeps the place, and a restart does too.
  const edit = (name) => app.run(`[...document.querySelectorAll('main a.item')].find((x) => x.textContent.includes('${name}')).click(); await new Promise((r) => setTimeout(r, 500)); btn('Edit').click(); await tick(); btn('Save').click(); await tick();`);
  await edit('Cash'); await app.go('accounts'); await edit('PRVI'); await app.reload(); await app.go('accounts'); assert.deepEqual(await names(app), want);
  await app.go('miles'); assert.equal((await names(app))[0], 'UOB PRVI Miles');
  assert.ok(await app.run(`document.getElementById('add').click(); await tick(); top().querySelector('[name=type][value=income]').click(); await tick(); const t = top().innerText; return t.indexOf('Cash') >= 0`));
  await app.run(`btn('Cancel').click(); await tick();`);

  // Leaving while reordering finishes it.
  await app.go('accounts'); await app.run(`btn('Reorder').click(); await tick();`); await app.go('stats'); await app.go('accounts');
  assert.equal(await app.run(`return document.querySelectorAll('main .icon-btn').length`), 0);
  // An account moved to another group doesn't drag that group up.
  await app.run(`const { store, model } = await import('/js/model.js'); store.put('accounts', { id: 'inv', name: 'Shares', kind: 'investment', openingCents: 1 }); await tick();`);
  await app.run(`[...document.querySelectorAll('main a.item')].find((x) => x.textContent.includes('Cash')).click(); await new Promise((r) => setTimeout(r, 500)); btn('Edit').click(); await tick(); set('Type', 'investment'); btn('Save').click(); await tick();`);
  await app.go('accounts'); assert.deepEqual(await heads(app), ['Bank and Cash', 'Credit Cards', 'Investments and CPF']);
  assert.deepEqual(app.errors, []);
}));

test('the smallest font size applies, is remembered, and keeps text readable', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.go('more');
  await app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.startsWith('Font Size')).click(); await tick();`);
  assert.deepEqual(await app.run(`return [...top().querySelectorAll('[name=size]')].map((x) => x.parentElement.textContent)`), ['Extra Small', 'Small', 'Standard', 'Large', 'Extra Large']);
  await app.run(`top().querySelector('[value=xs]').click(); btn('Done').click(); await tick();`); await app.reload();
  assert.equal(await app.run(`return parseFloat(getComputedStyle(document.documentElement).fontSize)`), 14);
  assert.match(await app.go('more'), /Font Size\s+Extra Small/);
  for (const v of ['transactions', 'stats', 'accounts', 'miles', 'more', 'categories']) {
    await app.go(v);
    const least = await app.run(`return Math.min(...[...document.querySelectorAll('.page *')].filter((x) => x.checkVisibility() && [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((x) => parseFloat(getComputedStyle(x).fontSize)))`);
    assert.ok(least >= 11, `${v} has ${least}px text`);
  }
  await app.run(`document.getElementById('add').click(); await tick();`);
  assert.equal(await app.run(`return [...top().querySelectorAll('input:not([type=radio], [type=checkbox]), select')].filter((x) => parseFloat(getComputedStyle(x).fontSize) < 16).length`), 0);
  assert.deepEqual(app.errors, []);
}));
