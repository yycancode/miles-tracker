// Leaving an account, card or friend out of Assets and Liabilities.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense, openCard } from './browser.js';

const cents = (s) => Math.round(Number(s.replace('−', '-').replace(/[^\d.-]/g, '')) * 100);
const sums = async (app) => { await app.go('accounts'); return (await app.run(`return [...document.querySelectorAll('.totals dd')].map((x) => x.textContent)`)).map(cents); };
const row = (app, name) => app.run(`return [...document.querySelectorAll('main .item')].find((x) => x.textContent.includes('${name}')).innerText`);
/** Opens Edit on the page showing, flips the switch and saves. */
const flip = (app) => app.run(`btn('Edit').click(); await tick(); const box = [...top().querySelectorAll('.switch')].find((x) => x.textContent.includes('Count in Totals')).querySelector('input');
  box.click(); btn('Save').click(); await tick(); await tick(); return document.querySelector('main').innerText;`);
/** How many rows say they're left out where it can be seen. Only screen readers are told, as the amount is grey. */
const seen = (app) => app.run(`return [...document.querySelectorAll('main .item *')].filter((x) => x.textContent === 'Not in totals' && x.getBoundingClientRect().width > 1).length`);
const saved = (app) => app.run(`return JSON.parse(localStorage['mmt.data'])`);

test('an account, card or friend can be left out of the totals, and put back', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '100');
  const ids = await app.run(`const { store, model } = await import('/js/model.js'); store.put('accounts', { id: 'cpf', name: 'CPF OA', kind: 'cpf', openingCents: 900000 }, 'accounts', { id: 'home', name: 'Home Loan', kind: 'loan', openingCents: -5000000 }, 'accounts', { id: 'ben', name: 'Ben', kind: 'person', openingCents: 4000 }); return model().accounts.map((a) => a.id)`);
  const [assets, debts] = await sums(app); const txns = (await saved(app)).txns.length;

  await app.go('account/cpf'); assert.match(await flip(app), /Not counted in your totals/);
  assert.deepEqual(await sums(app), [assets - 900000, debts, assets - 900000 - debts]);
  assert.match(await row(app, 'CPF OA'), /S\$9,000\.00/); assert.equal(await seen(app), 0);
  assert.doesNotMatch(await app.run(`return [...document.querySelectorAll('main h2')].find((x) => x.textContent === 'Investments and CPF').parentElement.innerText`), /S\$/);

  await app.go('account/home'); await flip(app); await app.go('account/ben'); await flip(app);
  await openCard(app, 'UOB Preferred'); assert.match(await flip(app), /Not counted in your totals/);
  assert.deepEqual((await sums(app)).slice(0, 2), [assets - 904000, debts - 5010000]);
  assert.equal(await seen(app), 0);

  // Nothing else changes: same entries, spending and miles.
  assert.equal((await saved(app)).txns.length, txns);
  assert.match(await app.go('stats'), /100\.00/); assert.match(await app.go('miles'), /S\$100\.00 owed/);

  // It lasts through other edits and a restart, then goes back on.
  await app.go('account/cpf'); await app.run(`btn('Edit').click(); await tick(); set('Current Balance', '9100'); btn('Save').click(); await tick();`);
  await app.reload(); assert.equal((await sums(app))[0], assets - 904000);
  await app.go('account/cpf'); assert.doesNotMatch(await flip(app), /Not counted/); assert.equal((await sums(app))[0], assets - 4000 + 10000);
  await openCard(app, 'UOB Preferred'); await flip(app); await app.go('account/home'); await flip(app); await app.go('account/ben'); await flip(app);
  assert.deepEqual((await sums(app)).slice(0, 2), [assets + 10000, debts]);
  assert.ok(ids.length && await app.overflow() <= 0); assert.deepEqual(app.errors, []);
}));

test('a debit card has no switch, as it holds no money of its own, and changing to a credit card keeps the choice', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.go('accounts');
  const shown = `[...top().querySelectorAll('.switch')].find((x) => x.textContent.includes('Count in Totals'))`;
  await app.run(`btn('Add Account').click(); await tick();`);
  assert.equal(await app.run(`return ${shown}.checkVisibility() && ${shown}.querySelector('input').checked`), true);
  assert.equal(await app.run(`set('Type', 'debit'); return ${shown}.checkVisibility()`), false);
  await app.run(`btn('Cancel').click(); await tick(); const { store } = await import('/js/model.js'); store.put('accounts', { id: 'old', name: 'Old Card', kind: 'other', openingCents: 0, uncounted: true });`);
  await app.go('account/old'); await app.run(`btn('Edit').click(); await tick(); btn('Change to Credit Card').click(); await tick(); set('Statement Day', '5'); btn('Save').click(); await tick();`);
  assert.equal((await saved(app)).cards.find((c) => c.id === 'old')?.uncounted, true); assert.deepEqual(app.errors, []);
}));

test('each account’s amount is blue for money you have, red for money you owe, and grey if it’s left out', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '100');
  await app.run(`const { store, model } = await import('/js/model.js'); const put = (id, kind, openingCents, more) => store.put('accounts', { id, name: id, kind, openingCents, ...more });
    put('Overdrawn', 'bank', -500); put('House', 'loan', -7000); put('Empty', 'cash', 0); put('Ben', 'person', 300); put('Ann', 'person', -400); put('Hidden', 'cpf', 900, { uncounted: true }); put('Old Loan', 'loan', -900, { uncounted: true });
    store.put('txns', { id: 'over', type: 'transfer', amountCents: 2000, accountId: model().accounts[0].id, toId: model().cards[1].id, date: model().today, createdAt: 1 }); await tick();`);
  const tone = `const c = (x) => getComputedStyle(x).color; const probe = (k) => { const e = document.createElement('i'); e.className = k; document.body.append(e); const v = c(e); e.remove(); return v; }; const names = { [probe('in')]: 'blue', [probe('out')]: 'red', [probe('muted')]: 'grey' };`;
  await app.go('accounts');
  assert.deepEqual(await app.run(`${tone} return Object.fromEntries([...document.querySelectorAll('main a.item')].map((x) => [x.querySelector('strong').textContent, names[c(x.querySelector('.right > span, span.num:not(.right)'))] || 'plain']))`), {
    'UOB Preferred Visa': 'red', 'Citi Rewards Mastercard': 'blue', 'UOB PRVI Miles': 'plain', 'Test <b>Bank</b>': 'blue', Cash: 'blue', Overdrawn: 'red', Empty: 'plain', House: 'red', 'Old Loan': 'grey', Hidden: 'grey', Ann: 'red', Ben: 'blue' });
  for (const [id, want] of [['Overdrawn', 'red'], ['House', 'red'], ['Empty', 'plain'], ['Ben', 'blue'], ['Ann', 'red'], ['Hidden', 'grey']]) {
    await app.go(`account/${id}`); assert.equal(await app.run(`${tone} return names[c(document.querySelector('.figure'))] || 'plain'`), want, id);
  }
  assert.deepEqual(app.errors, []);
}));
