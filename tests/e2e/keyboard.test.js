import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

const focused = (app) => app.run(`const a = document.activeElement; return a.getAttribute('aria-label') || a.closest('label')?.textContent || a.textContent`);

test('messages are visible, and everything works with a keyboard', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);

  // An error shows even when the form was scrolled down.
  await app.go('miles');
  const seen = await app.run(`btn('Add Card').click(); const d = top(); d.scrollTop = 9999; await tick(); btn('Save').click(); await tick(); await new Promise((r) => requestAnimationFrame(r)); const e = d.querySelector('.error').getBoundingClientRect(); const head = d.querySelector('header').getBoundingClientRect(); btn('Cancel').click(); return [e.height > 0, e.top >= head.bottom - 1, e.bottom <= innerHeight];`);
  assert.deepEqual(seen, [true, true, true]);

  // Enter in the amount works out a sum and moves to the categories, instead of saving.
  await app.run(`document.getElementById('add').click(); await tick(); set(top().querySelector('.amount'), '9+1'); top().querySelector('.amount').focus();`);
  await app.key('Enter');
  assert.deepEqual(await app.run(`return [!!document.querySelector('dialog[open]'), top().querySelector('.amount').value, document.activeElement.className]`), [true, '10.00', 'cat-key']);
  await app.run(`btn('Cancel').click(); await tick();`);

  // Enter on a card or category chooses it without saving the entry, and focus stays on it.
  await addExpense(app, '20', { merchant: 'Keyboard shop' });
  await app.go('transactions');
  await app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.includes('Keyboard shop')).click(); await tick(); [...top().querySelectorAll('.pay')].find((x) => x.getAttribute('aria-label').startsWith('Citi')).focus();`);
  await app.key('Enter');
  assert.match(await focused(app), /^Citi Rewards Mastercard, Est\./);
  await app.run(`top().querySelectorAll('.cat-key')[2].focus()`); await app.key('Enter');
  assert.deepEqual(await app.run(`const a = document.activeElement; return [a === top().querySelectorAll('.cat-key')[2], a.getAttribute('aria-pressed'), top().querySelector('.pay[aria-pressed=true]').getAttribute('aria-label').startsWith('Citi')]`), [true, 'true', true]);
  // Choosing how you paid keeps focus there too.
  await app.run(`top().querySelector('.method-button').click(); top().querySelector('[name=method]:checked').focus();`); await app.key('ArrowDown');
  assert.equal(await app.run(`return document.activeElement === top().querySelector('[name=method]:checked')`), true);
  await app.run(`btn('Cancel').click(); await tick();`);

  // Focus returns to the button that opened a form, or the page title if that button is gone.
  await app.go('more');
  const row = `[...document.querySelectorAll('main button')].filter((x) => x.textContent === 'Citi Rewards Mastercard')[0]`;
  await app.run(`const b = ${row}; b.focus(); b.click(); await tick(); btn('Save').click(); await tick();`);
  await app.until('focus to return', () => app.run(`return ${row} === document.activeElement`));
  await app.go('categories');
  await app.run(`btn('New Category').focus(); btn('New Category').click(); await tick();`);
  await app.run(`set('Name', 'Snacks'); btn('Save').click(); await tick();`);
  assert.equal(await focused(app), 'New Category');

  // The amount stays in view beside the keypad on a phone held sideways.
  await app.size(844, 390); await app.run(`document.getElementById('add').click(); await tick();`);
  assert.ok(await app.run(`const a = top().querySelector('.amount'); const r = a.getBoundingClientRect(); const d = top().querySelector('.dock').getBoundingClientRect(); return [r.top + 2, r.bottom - 2].every((y) => document.elementFromPoint(r.left + 9, y) === a) && r.right <= d.left + 1 && d.bottom <= innerHeight`));
  await app.run(`btn('Cancel').click(); await tick();`);

  // Category names have room on an iPad held upright, and large text doesn't spill sideways.
  for (const width of [744, 820, 960, 1024]) { await app.size(width, 1100); await app.go('stats'); assert.ok(await app.run(`return Math.min(...[...document.querySelectorAll('.breakdown .item .grow')].map((x) => x.clientWidth))`) > 130, `names at ${width}`); }
  await app.size(390, 844);
  await app.run(`document.documentElement.style.setProperty('font-size', '32px')`);
  for (const view of ['transactions', 'stats', 'accounts', 'miles', 'more']) { await app.go(view); assert.ok(await app.overflow() <= 0, `${view} at 200% text`); assert.equal(await app.run(`return [...document.querySelectorAll('.page *')].filter((x) => x.getBoundingClientRect().right > 391).length`), 0, `${view} is cut off at 200% text`); }
  assert.deepEqual(app.errors, []);
}));
