import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { withApp, addAccountsAndCards, addExpense, openCard } from './browser.js';

test('caps, paying a bill, editing and search', { timeout: 60000 }, () => withApp(async (app) => {
  await app.go('miles');
  await app.run(`btn('Add Card').click(); btn('Save').click(); if (!top().textContent.includes('statement day from 1 to 31')) throw Error('Missing day was accepted'); btn('Cancel').click();`);
  await addAccountsAndCards(app);
  await addExpense(app, '500', { merchant: '<img src=x onerror=alert(1)>' });
  await addExpense(app, '200', { merchant: 'Over cap' });
  await addExpense(app, '88.80', { how: 'online', payWith: 'Citi Rewards' });
  await addExpense(app, '120', { daysAgo: 40, merchant: 'Older' });
  await addExpense(app, '12.50', { payWith: 'Cash', merchant: 'Hawker' });
  assert.match(await openCard(app, 'UOB Preferred'), /Cap used/);

  assert.match(await app.go('accounts'), /UOB Preferred Visa\s+S\$120\.00 (due|overdue)/);
  await openCard(app, 'UOB Preferred');
  await app.run(`btn('Mark as Paid').click(); await tick(); if (top().querySelector('.amount').value !== '120.00') throw Error('Wrong amount'); btn('Save').click();`);
  assert.match(await app.go('accounts'), /4,880\.50/);
  assert.match(await app.go('transactions'), /Payment to UOB Preferred Visa/);
  assert.match(await openCard(app, 'UOB Preferred', 'statements'), /Paid/);

  await app.go('transactions');
  assert.equal(await app.run(`return document.querySelectorAll('main img:not([src^="/cards/"]), main b').length`), 0);
  await app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.includes('Hawker')).click(); set(top().querySelector('.amount'), '13.50'); btn('Save').click();`);
  assert.match(await app.run(`document.querySelector('[aria-label=Search]').click(); set(document.querySelector('[type=search]'), 'hawk'); return text()`), /1 entry[^]*13\.50/);
  assert.deepEqual(app.errors, []);
}));

test('backup, erase, import, reload and offline keep every screen the same', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '45.60'); await addExpense(app, '120', { daysAgo: 40 });
  const screens = async () => { let all = ''; for (const v of ['transactions', 'miles', 'accounts', 'stats', 'categories', 'repeats']) all += await app.go(v); return all; };
  const before = await screens();

  await app.go('more');
  await app.run(`btn('Export Backup').click()`);
  const file = await app.until('the backup file', () => readdirSync(app.downloads).find((f) => f.endsWith('.json') && statSync(join(app.downloads, f)).size));
  await app.run(`btn('Erase All Data').click(); await tick(); btn('Erase Everything').click(); await tick();`);
  assert.match(await app.go('transactions'), /Start With a Card/);

  await app.go('more');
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
  assert.match(await app.go('transactions'), /Offline kopi/);
}));

test('a card set to pay on its statement date can be paid that day', { timeout: 60000 }, () => withApp(async (app) => {
  await app.go('accounts');
  for (const name of ['First', 'Bills']) await app.run(`btn('Add Account').click(); set('Name', '${name}'); set('Current Balance', '1000'); btn('Save').click();`);
  await app.go('miles');
  await app.run(`const { today } = await import('/js/domain/dates.js');
    btn('Add Card').click(); set('Statement Day', String(Number(today().slice(8)))); set('Pay On', 'statement');
    const from = ctl('Usually Pay From'); set(from, [...from.options].find((o) => o.text === 'Bills').value); btn('Save').click();`);
  await addExpense(app, '80');
  assert.match(await app.go('transactions'), /Pay UOB Preferred Visa\s*Due \w+ \d+ \w+, in 25 days\s+S\$80\.00/);
  await app.shot('pay-on-statement-date');
  await app.run(`document.querySelector('.pay-bill').click(); await tick(); btn('Save').click();`);
  assert.equal(await app.run(`return document.querySelectorAll('.pay-bill').length`), 0, 'it goes once it’s paid');
  assert.match(await app.go('accounts'), /Bills\s+S\$920\.00/);
  await addExpense(app, '5');
  assert.match(await openCard(app, 'UOB Preferred'), /This Bill\s+S\$5\.00\s+Not Billed Yet\s+S\$0\.00\s+Total Owed\s+S\$5\.00/);
  assert.deepEqual(app.errors, []);
}));

test('fast entry: keypad sums, own categories, suggestions, favourites and repeats', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.go('categories');
  await app.run(`btn('New Category').click(); set('Name', 'Kopi'); set('Part Of', 'dining'); btn('Save').click(); await tick();`);
  await app.run(`document.getElementById('add').click(); await tick();
    for (const k of ['1', '2', '.', '5', '+', '3', '×', '2']) btn(k).click();
    if (!top().querySelector('.sum').textContent.includes('18.50')) throw Error('Sum: ' + top().querySelector('.sum').textContent);
    choose('Dining'); choose('Kopi'); choose('UOB PRVI'); set('Merchant', 'Ya Kun'); btn('Save').click(); await tick();`);
  assert.match(await app.go('transactions'), /Ya Kun\s+Kopi, UOB PRVI Miles\s+S\$18\.50/);
  assert.match(await app.spending(), /Expenses\s+S\$18\.50\s+100% on Dining\s+Dining\s+100%\s+S\$18\.50\s+By Card\s+UOB PRVI Miles\s+S\$18\.50/);
  assert.match(await app.go('category/dining'), /Kopi\s+S\$18\.50/);
  // A suggestion fills in the category and card; then save it as a favourite that repeats monthly.
  await app.run(`const d = await import('/js/domain/dates.js');
    document.getElementById('add').click(); set(top().querySelector('.amount'), '20'); set('Merchant', 'ya'); btn('Ya Kun').click();
    if (top().querySelector('.subs [aria-pressed=true]')?.textContent !== 'Kopi') throw Error('Suggestion not applied');
    btn('Save as Favourite').click(); set('Date', d.addDays(d.today(), -65)); set('Repeat', 'month'); btn('Save').click(); await tick();`);
  const made = () => app.run(`return JSON.parse(localStorage['mmt.data']).txns.filter((t) => t.id.startsWith('rep:') && !t.deleted).length`);
  assert.equal(await made(), 3);
  await app.reload(); assert.equal(await made(), 3);
  assert.match(await app.go('repeats'), /Ya Kun[^]*Every Month, next on/);
  await app.go('transactions');
  await app.run(`document.getElementById('add').click(); await tick(); btn('Favourites').click(); await tick(); top().querySelector('button.item').click(); await tick(); if (top().querySelector('.amount').value !== '20.00') throw Error('Favourite amount'); btn('Cancel').click();`);
  assert.deepEqual(app.errors, []);
}));

test('data from the first version opens with the same totals', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '45.60'); await addExpense(app, '30', { payWith: 'Cash' });
  const before = [await app.go('accounts'), await app.go('miles'), await app.spending()];
  await app.run(`const d = JSON.parse(localStorage['mmt.data']); d.version = 1; delete d.categories; delete d.favourites; delete d.repeats; localStorage['mmt.data'] = JSON.stringify(d);`);
  await app.reload();
  assert.deepEqual([await app.go('accounts'), await app.go('miles'), await app.spending()], before);
  assert.deepEqual(app.errors, []);
}));

test('split a dinner, get reminded, record a repayment and write off the rest', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '120', { merchant: 'Team dinner', category: 'Dining', save: false });
  await app.run(`top().querySelector('.split-button').click(); await tick(); for (const n of ['Ben', 'Siti', 'Wei']) { set(top().querySelector('.add-row input'), n); btn('Add').click(); } btn('Done').click(); await tick();
    if (!top().textContent.includes('Your share S$30.00')) throw Error(top().textContent); btn('Save').click(); await tick();`);
  assert.match(await app.go('transactions'), /Team dinner\s+Dining, UOB Preferred Visa\s+Your share of S\$120\.00\s+S\$30\.00\s+Est\. 480 miles/);
  assert.match(await app.spending(), /Dining\s+100%\s+S\$30\.00/);
  assert.match(await app.go('accounts'), /Friends\s+Ben\s+Ask on [^\n]+\s+S\$30\.00\s+Owes you/);
  const ben = await app.run(`return JSON.parse(localStorage['mmt.data']).accounts.find((a) => a.name === 'Ben').id`);
  const page = () => app.go(`account/${ben}`);
  // The reminder appears on its day, and sharing it moves the next one a week on.
  await page();
  await app.run(`const d = await import('/js/domain/dates.js'); btn('Edit').click(); set('Remind Me to Ask On', d.today()); btn('Save').click(); await tick();
    navigator.share = async (x) => { window.sent = x.text; };`);
  assert.match(await app.go('transactions'), /Ben owes you S\$30\.00/);
  await app.run(`btn('Remind').click(); await tick();`);
  assert.match(await app.run('return window.sent'), /^Hi Ben, a quick reminder about S\$30\.00 for Team dinner on .+ Thanks!$/);
  assert.doesNotMatch(await app.go('transactions'), /Ben owes you/);
  // S$10 back, then give up on the rest.
  await page();
  await app.run(`btn('Record Repayment').click(); await tick(); set(top().querySelector('.amount'), '10'); btn('Save').click(); await tick();`);
  assert.match(await page(), /Owes You\s+S\$20\.00[^]*Ben paid you back/);
  await app.run(`btn('Write Off').click(); await tick(); btn('Save').click(); await tick();`);
  assert.match(await page(), /Settled\s+S\$0\.00/);
  const stats = await app.spending();
  assert.match(stats, /Expenses\s+S\$50\.00/); assert.match(await app.run(`btn('Income').click(); await tick(); const all = text(); btn('Expenses').click(); return all`), /No income/);
  // A friend pays for you, then you pay them back.
  await page();
  await app.run(`btn('They Paid for Me').click(); await tick(); set(top().querySelector('.amount'), '15'); btn('Save').click(); await tick();`);
  assert.match(await page(), /You Owe\s+S\$15\.00/);
  await app.run(`btn('Pay Back').click(); await tick(); btn('Save').click(); await tick();`);
  assert.match(await page(), /Settled/);
  await app.reload(); assert.match(await app.go('accounts'), /Siti/);
  assert.deepEqual(app.errors, []);
}));

test('miles finder adds place and card miles, and records the purchase', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.go('miles');
  await app.run(`document.querySelector('a[href="#finder"]').click(); await tick();`);
  // A typed rate keeps this test independent of promotions that end.
  const text = await app.run(`set('Where', 'pelago:kris'); set('Amount', '100'); set('Miles Per', '5'); return text()`);
  assert.match(text, /KrisFlyer miles\s+500/); assert.match(text, /Estimated Total\s+6[0-9]{2}/);
  await app.run(`btn('Record This Purchase').click(); await tick(); btn('Save').click(); await tick();`);
  assert.match(await app.go('transactions'), /Pelago\s+Flights & Hotels, UOB PRVI Miles\s+S\$100\.00/);
  assert.match(await app.run(`location.hash = 'finder'; await tick(); set('Where', 'heymax:voucher'); return text()`), /Max Miles\s+100/);
  assert.deepEqual(app.errors, []);
}));

test('a card with a category you choose earns the bonus there, and a change waits for next quarter', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.run(`btn('Add Card').click(); set('Card Type', 'uob-ladys'); set('Statement Day', '9'); set('Bonus Category', 'dining'); btn('Save').click(); await tick();`);
  await addExpense(app, '100', { category: 'Dining', payWith: 'UOB Lady', how: 'card' }); await addExpense(app, '100', { category: 'Groceries', payWith: 'UOB Lady', how: 'card' });
  const page = await openCard(app, 'UOB Lady');
  assert.match(page, /440/); assert.match(page, /Bonus Categories\s+Dining/); assert.match(page, /Dining[^]*S\$900\.00/);
  await app.shot('lady-card');
  await app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.startsWith('Bonus Categories')).click(); await tick(); set('Bonus Category', 'travel'); btn('Save').click(); await tick();`);
  assert.match(await app.run('return text()'), /Bonus Categories\s+Dining\s+Travel from 1 (Jan|Apr|Jul|Oct) \d{4}/); assert.match(await app.run('return text()'), /440/);
  // Editing the card keeps the choices. A card whose bank decides has no such line.
  await app.run(`btn('Edit').click(); await tick(); set('Last 4 Digits', '1234'); btn('Save').click(); await tick();`); assert.match(await app.run('return text()'), /Travel from/);
  assert.doesNotMatch(await openCard(app, 'UOB Preferred'), /Bonus Categories/);
  assert.deepEqual(app.errors, []);
}));

test('font size applies at once, is remembered, and goes back if you cancel', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.go('more');
  const size = () => app.run(`return parseFloat(getComputedStyle(document.documentElement).fontSize)`);
  const open = () => app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.startsWith('Font Size')).click(); await tick();`);
  assert.equal(await size(), 16);
  await open(); await app.run(`top().querySelector('[value=xl]').click()`); assert.equal(await size(), 20);
  await app.run(`btn('Cancel').click(); await tick();`); assert.equal(await size(), 16);
  await open(); await app.run(`top().querySelector('[value=s]').click(); btn('Done').click(); await tick();`);
  assert.match(await app.run('return text()'), /Font Size\s+Small/); await app.reload(); assert.equal(await size(), 15);
  // Boxes you type in stay at 16px, or iPhones zoom in.
  await app.run(`document.getElementById('add').click(); await tick();`);
  assert.deepEqual(await app.run(`return [...top().querySelectorAll('input:not([type=radio], [type=checkbox]), select')].filter((x) => parseFloat(getComputedStyle(x).fontSize) < 16).length`), 0);
  await app.run(`btn('Cancel').click(); await tick();`);
  await app.go('more'); await app.run(`btn('Erase All Data').click(); await tick(); btn('Erase Everything').click(); await tick();`); await app.reload(); assert.equal(await size(), 15);
  assert.deepEqual(app.errors, []);
}));

test('the entry page points out a better card, and a missing card picture is drawn instead', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '100', { payWith: 'UOB PRVI', save: false });
  // Every card says what it would earn, best first, and a tap on the tip changes to the best one.
  assert.deepEqual(await app.run(`return [...top().querySelectorAll('.pay')].slice(0, 3).map((x) => x.getAttribute('aria-label'))`), ['UOB Preferred Visa, Est. 400 miles', 'UOB PRVI Miles, Est. 140 miles', 'Citi Rewards Mastercard, Est. 40 miles']);
  assert.equal(await app.run(`return top().querySelector('.tip').textContent`), 'Most miles: UOB Preferred Visa');
  await app.run(`top().querySelector('.tip').click(); await tick();`);
  assert.deepEqual(await app.run(`return [top().querySelector('.pay[aria-pressed=true] .earns').textContent, top().querySelector('.side').textContent, !!top().querySelector('.tip')]`), ['Est. 400 miles', 'UOB Preferred Visa', false]);
  // Another way of paying puts another card first.
  assert.match(await app.run(`top().querySelector('[name=method][value=card]').click(); await tick(); return top().querySelector('.pay').getAttribute('aria-label')`), /^UOB PRVI Miles/);
  await app.run(`btn('Cancel').click(); await tick();`);
  await app.go('miles');
  assert.ok(await app.until('the pictures', () => app.run(`return [...document.querySelectorAll('main img.art')].filter((x) => x.complete && x.naturalWidth).length === 3`)));
  await app.run(`document.querySelector('main img.art').src = '/cards/gone.jpg'`);
  assert.ok(await app.until('the drawn card', () => app.run(`return !!document.querySelector('main .art.drawn')`)));
}));

test('the entry page keeps its parts apart at every font size, and + is on every tab', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  for (const category of ['Entertainment', 'Department Stores & Clothing', 'Subscriptions', 'Groceries']) await addExpense(app, '5', { category });
  for (const view of ['transactions', 'stats', 'accounts', 'miles', 'more']) { await app.go(view); assert.ok(await app.run(`return document.getElementById('add').checkVisibility()`), view); }
  for (const size of ['xs', 's', '', 'l', 'xl']) for (const width of [320, 390, 820]) {
    await app.size(width, 844); await app.run(`document.documentElement.dataset.size = '${size}'; document.getElementById('add').click(); await tick();`);
    const where = `${size || 'standard'} at ${width}`;
    assert.ok(await app.overflow() <= 0, where);
    assert.deepEqual(await app.run(`const box = (q) => top().querySelector(q).getBoundingClientRect();
      const types = [...top().querySelectorAll('[name=type]')].map((x) => x.parentElement.getBoundingClientRect().top);
      const cut = [...top().querySelectorAll('.words span, .cat-key, .quick button, .pay[aria-label*=Est] > span:last-child')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent);
      return [box('.sign').right <= box('.amount').left + 1, new Set(types).size, cut]`), [true, 1, []], where);
    await app.run(`btn('Cancel').click(); await tick();`);
  }
}));

test('refunds never suggest another card, cash has no card payment type, and a deleted entry can be undone', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '100', { payWith: 'UOB PRVI', save: false });
  assert.deepEqual(await app.run(`const at = () => [!!top().querySelector('.tip'), !!top().querySelector('.method-button')]; const a = at();
    top().querySelector('[name=type][value=refund]').click(); const b = at(); top().querySelector('[name=type][value=expense]').click(); choose('Cash'); return [a, b, at()]`), [[true, true], [false, true], [false, false]]);
  await app.run(`btn('Cancel').click(); await tick();`);
  await addExpense(app, '1234567.89', { merchant: 'Big one' }); await app.run('await tick()');
  const before = await app.go('accounts'); await app.go('transactions');
  await app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.includes('Big one')).click(); await tick(); btn('Delete').click(); await tick(); btn('Delete').click(); await tick();`);
  assert.doesNotMatch(await app.run('return text()'), /Big one/);
  await app.run(`[...document.querySelectorAll('.toast button')].find((x) => x.textContent === 'Undo').click(); await tick();`);
  assert.match(await app.run('return text()'), /Big one/); assert.equal(await app.go('accounts'), before);
  // Large figures wrap instead of running into each other, and can be searched as they're shown.
  await app.go('transactions'); await app.run(`document.getElementById('add').click(); await tick(); top().querySelector('[name=type][value=income]').click(); set(top().querySelector('.amount'), '1234567.89'); btn('Save').click(); await tick();`);
  for (const size of ['', 'l', 'xl']) for (const width of [320, 390]) { await app.size(width, 844); assert.equal(await app.run(`document.documentElement.dataset.size = '${size}'; await tick();
    const r = [...document.querySelectorAll('.totals > div > *')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); });
    return r.some((a, i) => r.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1))`), false, `${size} ${width}`); assert.ok(await app.overflow() <= 0); }
  await app.run(`document.querySelector('[aria-label=Search]').click(); set(document.querySelector('[type=search]'), 'S$1,234,567.89');`);
  assert.match(await app.run('return text()'), /2 entries/);
  await app.run(`document.querySelector('nav a').click(); await tick();`);
  assert.equal(await app.run(`return !!document.querySelector('[type=search]')`), false);
  assert.deepEqual(app.errors, []);
}));
