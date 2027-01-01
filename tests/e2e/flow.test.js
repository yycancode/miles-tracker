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
  await app.run(`[...document.querySelectorAll('.bill')].find((x) => x.textContent.includes('120.00')).querySelector('.btn').click(); await tick(); if (top().querySelector('.amount').value !== '120.00') throw Error('Wrong amount'); btn('Save').click();`);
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

test('a card set to pay on its statement date can be paid that day', { timeout: 60000 }, () => withApp(async (app) => {
  await app.go('accounts');
  for (const name of ['First', 'Bills']) await app.run(`btn('Add account').click(); set('Name', '${name}'); set('Current balance', '1000'); btn('Save').click();`);
  await app.go('cards');
  await app.run(`const { today } = await import('/js/domain/dates.js');
    btn('Add card').click(); set('Statement day', String(Number(today().slice(8)))); set('Pay on', 'statement');
    const from = ctl('Usually pay from'); set(from, [...from.options].find((o) => o.text === 'Bills').value); btn('Save').click();`);
  await addExpense(app, '80');
  assert.match(await app.go('home'), /Ready to pay\s+UOB Preferred Visa\s+Due in 25 days\s+Statement date[^]*Payment due[^]*S\$80\.00/);
  await app.shot('pay-on-statement-date');
  await app.run(`btn('Pay').click(); await tick(); btn('Save').click();`);
  assert.match(await app.go('home'), /Nothing to pay right now/);
  assert.match(await app.go('accounts'), /Bills\s+Bank account\s+S\$920\.00/);
  await addExpense(app, '5');
  assert.match(await app.go('cards'), /S\$5\.00 left to pay/);
  assert.deepEqual(app.errors, []);
}));
