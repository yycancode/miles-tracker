import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

test('caps, paying a bill, editing and search', { timeout: 60000 }, () => withApp(async (app) => {
  await app.go('cards');
  await app.run(`btn('Add card').click(); btn('Save').click(); if (!top().textContent.includes('statement day from 1 to 31')) throw Error('Missing day was accepted'); btn('Cancel').click();`);
  await addAccountsAndCards(app);
  await addExpense(app, '500', { merchant: '<img src=x onerror=alert(1)>' });
  await addExpense(app, '200', { merchant: 'Over cap' });
  await addExpense(app, '88.80', { how: 'online', payWith: 'Citi Rewards' });
  await addExpense(app, '120', { daysAgo: 40, merchant: 'Older' });
  await addExpense(app, '12.50', { payWith: 'Cash', merchant: 'Hawker' });
  assert.match(await app.go('cards'), /Cap used/);

  await app.go('home');
  await app.run(`btn('Pay').click(); await tick(); if (top().querySelector('.amount').value !== '120.00') throw Error('Wrong amount'); btn('Save').click();`);
  const accounts = await app.go('accounts');
  assert.match(accounts, /4,880\.50/);
  assert.match(accounts, /Payment to UOB Preferred Visa/);
  assert.match(await app.go('cards'), /Paid/);

  await app.go('expenses');
  assert.equal(await app.run(`return document.querySelectorAll('main img, main b').length`), 0);
  await app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.includes('Hawker')).click(); set(top().querySelector('.amount'), '13.50'); btn('Save').click();`);
  assert.match(await app.run(`set(document.querySelector('[type=search]'), 'hawk'); return text()`), /1 entry, S\$13\.50 spent/);
  assert.deepEqual(app.errors, []);
}));

test('backup, erase, import, reload and offline keep every screen the same', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '45.60'); await addExpense(app, '120', { daysAgo: 40 });
  const screens = async () => { let all = ''; for (const v of ['home', 'cards', 'accounts', 'budget', 'expenses']) all += await app.go(v); return all; };
  const before = await screens();

  await app.go('settings');
  await app.run(`btn('Export backup').click()`);
  const file = await app.until('the backup file', () => readdirSync(app.downloads).find((f) => f.endsWith('.json')));
  await app.run(`btn('Erase all data').click(); await tick(); btn('Erase everything').click(); await tick();`);
  assert.match(await app.go('home'), /Start with a card/);

  await app.go('settings');
  await app.chooseFile(join(app.downloads, file));
  await app.until('the import choices', () => app.run(`btn('Merge').click(); return true`));
  await app.run('await tick()');
  assert.equal(await screens(), before);
  await app.reload();
  assert.equal(await screens(), before);

  await app.run('await navigator.serviceWorker.ready');
  await app.offline();
  await app.reload();
  assert.equal(await screens(), before);
  await addExpense(app, '5', { merchant: 'Offline kopi' });
  assert.match(await app.go('expenses'), /Offline kopi/);
}));
