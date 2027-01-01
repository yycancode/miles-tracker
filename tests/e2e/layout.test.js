import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

const SIZES = [['small', 320, 568, true], ['iphone', 390, 844, true], ['ipad', 820, 1180, true], ['mac', 1280, 800, false]];
test('nothing overflows sideways on any screen, size or colour mode', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '650', { merchant: 'A shop with quite a long name to wrap' });
  await addExpense(app, '120', { daysAgo: 40 });
  await app.go('budget');
  await app.run(`btn('Set budgets').click(); set('Everything', '700'); btn('Save').click(); await tick();`);
  await app.run(`document.querySelectorAll('.toast').forEach((x) => x.remove())`);
  const check = async (name) => { await app.shot(name); assert.ok(await app.overflow() <= 0, `${name} overflows`); };
  for (const [size, ...dims] of SIZES) {
    await app.size(...dims);
    for (const mode of ['light', 'dark']) {
      await app.colours(mode);
      for (const view of ['home', 'expenses', 'cards', 'accounts', 'budget', 'settings']) { await app.go(view); await check(`${size}-${mode}-${view}`); }
      await addExpense(app, '30', { save: false }); await check(`${size}-${mode}-entry-form`); await app.run(`btn('Cancel').click(); await tick();`);
      await app.go('cards'); await app.run(`btn('Edit').click(); await tick();`); await check(`${size}-${mode}-card-form`); await app.run(`btn('Cancel').click(); await tick();`);
    }
  }
  assert.deepEqual(app.errors, []);
}));
