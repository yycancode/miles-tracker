// Version 3.4: pictures and tiles that sit in the middle, and no icon offered twice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, openCard } from './browser.js';

/** How far the middle of the drawing or words is from the middle of what holds them. */
const OFF = `const mid = (r, side) => side === 'x' ? (r.left + r.right) / 2 : (r.top + r.bottom) / 2;`;

test('the big icon on a category is in the middle, at every size', { timeout: 60000 }, () => withApp(async (app) => {
  await app.go('categories'); await app.run(`btn('New Category').click(); await tick(); set('Name', 'food 🍔'); await tick();`);
  for (const [w, h] of [[320, 700], [390, 844], [820, 1180], [1440, 900]]) for (const size of ['xs', '', 'xl']) {
    await app.size(w, h, w < 1000);
    const off = await app.run(`${OFF} document.documentElement.dataset.size = '${size}'; await tick(); const box = top().querySelector('.preview').getBoundingClientRect();
      return [...top().querySelectorAll('.preview svg, .preview strong')].map((x) => Math.abs(mid(x.getBoundingClientRect(), 'x') - mid(box, 'x')))`);
    assert.equal(off.length, 2); assert.ok(Math.max(...off) <= 1, `${w} ${size}: ${off}`);
  }
  // Every choice looks different.
  const shapes = await app.run(`return [...top().querySelectorAll('.pick-icon svg')].map((x) => x.innerHTML)`);
  assert.equal(new Set(shapes).size, shapes.length);
  assert.deepEqual(app.errors, []);
}));

test('a category that used the second bicycle keeps its picture, and the picker shows it as chosen', { timeout: 60000 }, () => withApp(async (app) => {
  await app.run(`const { store } = await import('/js/model.js'); store.put('categories', { id: 'b', name: 'Cycling', kind: 'expense', parentId: null, milesType: 'other', order: 0, icon: 'bike', tone: 'green' }); await tick();`);
  await app.go('categories'); await app.run(`[...document.querySelectorAll('main button')].find((x) => x.textContent === 'Cycling').click(); await tick();`);
  assert.equal(await app.run(`return top().querySelector('.pick-icon :checked').getAttribute('aria-label')`), 'Bicycle');
}));

test('category tiles on Add Entry have their contents in the middle', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.run(`const { store } = await import('/js/model.js'); for (const c of store.state.categories.filter((x) => !x.deleted)) store.remove('categories', c.id); store.put('categories', { id: 'f', name: 'food 🍔', kind: 'expense', parentId: null, milesType: 'dining', order: 0 }); await tick();`);
  for (const long of [false, true]) {
    if (long) await app.run(`const { store } = await import('/js/model.js'); store.put('categories', { id: 'g', name: 'Department Stores', kind: 'expense', parentId: null, milesType: 'fashion', order: 1 }); await tick();`);
    for (const [w, h] of [[320, 568], [390, 660], [390, 844], [820, 1180]]) for (const size of ['', 'xl']) {
      await app.size(w, h); const gaps = await app.run(`document.documentElement.dataset.size = '${size}'; document.getElementById('add').click(); await tick();
        const out = [...top().querySelectorAll('.cat-key')].map((k) => { const b = k.getBoundingClientRect(); return Math.abs((k.firstChild.getBoundingClientRect().top - b.top) - (b.bottom - k.lastChild.getBoundingClientRect().bottom)); });
        btn('Cancel').click(); await tick(); return out`);
      assert.equal(gaps.length, long ? 3 : 2); assert.ok(Math.max(...gaps) <= 1.5, `${w}x${h} ${size} ${long}: ${gaps}`);
    }
  }
  assert.deepEqual(app.errors, []);
}));

test('the budget line is big enough to tap, and a card’s rules fit at the largest text', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.run(`const { store } = await import('/js/model.js'); store.put('budgets', { id: 'budget:_total', category: '_total', limitCents: 200000 }); await tick();`);
  await app.go('transactions');
  for (const size of ['xs', '']) assert.ok(await app.run(`document.documentElement.dataset.size = '${size}'; await tick(); return document.querySelector('.budget-left').getBoundingClientRect().height`) >= 44, size);
  await openCard(app, 'Citi'); await app.run(`btn('Edit').click(); await tick(); top().querySelector('details').open = true;`);
  for (const w of [320, 360, 390]) for (const size of ['', 'l', 'xl']) {
    await app.size(w, 844); await app.run(`document.documentElement.dataset.size = '${size}'; await tick();`); assert.ok(await app.overflow() <= 0, `${w} ${size}`);
  }
  // At the usual size the choices stay in two columns.
  await app.run(`document.documentElement.dataset.size = ''; await tick();`);
  assert.equal(await app.run(`return getComputedStyle(top().querySelector('.checks')).gridTemplateColumns.split(' ').length`), 2);
}));
