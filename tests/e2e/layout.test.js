import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

const SIZES = [['small', 320, 568, true], ['iphone', 390, 844, true], ['ipad', 820, 1180, true], ['mac', 1280, 800, false]];
// Each size has its own browser. Two at a time keeps this quick without straining the computer.
describe('nothing overflows sideways', { concurrency: 2 }, () => SIZES.forEach(([size, ...dims]) => test(`${size}, light and dark`, { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '650', { merchant: 'A shop with quite a long name to wrap' });
  await addExpense(app, '120', { daysAgo: 40 });
  const extra = [['Groceries', 212.4, 2], ['Bus & MRT', 48.2, 1], ['Petrol', 96, 3], ['Flights & Hotels', 1480, 12], ['Entertainment', 64, 5], ['Utilities', 131.7, 8], ['Insurance', 88, 9], ['Education', 40, 4], ['Hospital', 25, 6], ['Groceries', 190, 64]];
  for (const [category, amount, n] of extra) { await addExpense(app, String(amount), { category }); await addExpense(app, String(amount / 2), { category, daysAgo: n, payWith: 'Citi' }); }
  await addExpense(app, '120', { merchant: 'Team dinner', save: false });
  await app.run(`top().querySelector('.split-button').click(); await tick(); for (const n of ['Ben', 'Siti with a longer name', 'Wei']) { set(top().querySelector('.add-row input'), n); btn('Add').click(); } btn('Done').click(); btn('Save').click(); await tick();`);
  const friend = await app.run(`return JSON.parse(localStorage['mmt.data']).accounts.find((a) => a.name === 'Ben').id`);
  await app.go('stats');
  await app.run(`btn('Budget').click(); btn('Set Budgets').click(); set('Everything', '700'); btn('Save').click(); await tick(); btn('Expenses').click();`);
  await app.run(`document.querySelectorAll('.toast').forEach((x) => x.remove())`);
  const card = await app.run(`return JSON.parse(localStorage['mmt.data']).cards[0].id`);
  const check = async (name) => { await app.shot(name); assert.ok(await app.overflow() <= 0, `${name} overflows`); };
  await app.size(...dims);
  for (const mode of ['light', 'dark']) {
    await app.colours(mode);
    await app.go('transactions');
    for (const tab of ['Daily', 'Calendar', 'Weekly', 'Monthly']) { await app.run(`btn('${tab}').click(); document.querySelector('.week')?.setAttribute('open', '')`); await check(`${size}-${mode}-${tab.toLowerCase()}`); }
    await app.run(`btn('Daily').click(); document.querySelector('[aria-label=Search]').click()`); await check(`${size}-${mode}-search`); await app.run(`document.querySelector('[aria-label="Close search"]').click()`);
    for (const view of ['stats', 'accounts', 'miles', 'finder', 'more', 'categories', 'category/groceries', `card/${card}`, `statements/${card}`]) { await app.go(view); await check(`${size}-${mode}-${view.split('/')[0] + (view.includes('/') ? '-page' : '')}`); }
    await app.go(`account/${friend}`); await check(`${size}-${mode}-friend`);
    await app.run(`document.getElementById('add').click(); await tick();`); await check(`${size}-${mode}-keypad`);
    await app.run(`top().querySelector('.details-button').click(); await tick();`); await check(`${size}-${mode}-details`); await app.run(`btn('Cancel').click(); await tick();`);
    await addExpense(app, '30', { save: false }); await check(`${size}-${mode}-entry-form`);
    for (const how of ['Equally', 'Amounts', 'Shares']) { await app.run(`top().querySelector('.split-button').click(); await tick(); [...top().querySelectorAll('.tick')].find((x) => x.textContent === 'Siti with a longer name').click(); [...top().querySelectorAll('label')].find((x) => x.textContent === '${how}').click(); await tick();`); await check(`${size}-${mode}-split-${how.toLowerCase()}`); await app.run(`btn('Cancel').click(); await tick();`); }
    await app.run(`btn('Cancel').click(); await tick();`);
    await app.run(`location.hash = 'card/${card}'; await tick(); btn('Edit').click(); await tick();`); await check(`${size}-${mode}-card-form`); await app.run(`btn('Cancel').click(); await tick();`);
  }
  assert.deepEqual(app.errors, []);
}))));
