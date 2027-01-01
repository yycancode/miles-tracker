import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

const SIZES = [['small', 320, 568, true], ['iphone', 390, 844, true], ['ipad', 820, 1180, true], ['mac', 1280, 800, false]];
test('nothing overflows sideways on any screen, size or colour mode', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '650', { merchant: 'A shop with quite a long name to wrap' });
  await addExpense(app, '120', { daysAgo: 40 });
  await app.go('stats');
  await app.run(`btn('Budget').click(); btn('Set budgets').click(); set('Everything', '700'); btn('Save').click(); await tick(); btn('Stats').click();`);
  await app.run(`document.querySelectorAll('.toast').forEach((x) => x.remove())`);
  const card = await app.run(`return JSON.parse(localStorage['mmt.data']).cards[0].id`);
  const check = async (name) => { await app.shot(name); assert.ok(await app.overflow() <= 0, `${name} overflows`); };
  for (const [size, ...dims] of SIZES) {
    await app.size(...dims);
    for (const mode of ['light', 'dark']) {
      await app.colours(mode);
      await app.go('transactions');
      for (const tab of ['Daily', 'Calendar', 'Weekly', 'Monthly']) { await app.run(`btn('${tab}').click(); document.querySelector('.week')?.setAttribute('open', '')`); await check(`${size}-${mode}-${tab.toLowerCase()}`); }
      await app.run(`btn('Daily').click(); document.querySelector('[aria-label=Search]').click()`); await check(`${size}-${mode}-search`); await app.run(`document.querySelector('[aria-label="Close search"]').click()`);
      for (const view of ['stats', 'accounts', 'miles', 'more', 'categories', 'category/dining', `account/${card}`]) { await app.go(view); await check(`${size}-${mode}-${view.split('/')[0] + (view.includes('/') ? '-page' : '')}`); }
      await app.run(`document.getElementById('add').click(); await tick();`); await check(`${size}-${mode}-keypad`);
      await app.run(`top().querySelector('.done').click(); await tick();`); await check(`${size}-${mode}-category-picker`); await app.run(`btn('Cancel').click(); await tick();`);
      await addExpense(app, '30', { save: false }); await check(`${size}-${mode}-entry-form`); await app.run(`btn('Cancel').click(); await tick();`);
      await app.run(`location.hash = 'miles'; await tick(); btn('Edit').click(); await tick();`); await check(`${size}-${mode}-card-form`); await app.run(`btn('Cancel').click(); await tick();`);
    }
  }
  assert.deepEqual(app.errors, []);
}));
