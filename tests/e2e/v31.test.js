// Amounts in colour, even gaps, and a bottom bar that fits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense, openCard } from './browser.js';

/** One of each kind of entry, all for different amounts. */
const SEED = `const { store, model } = await import('/js/model.js'); const m = model(); const card = m.cards.find((c) => c.name.includes('Preferred')).id; const [bank, cash] = m.accounts.map((a) => a.id);
  store.put('accounts', { id: 'ben', name: 'Ben', kind: 'person', openingCents: 0 });
  const put = (type, amountCents, accountId, more) => store.put('txns', { id: type + amountCents, type, amountCents, accountId, date: m.today, createdAt: amountCents, category: null, ...more });
  put('expense', 1100, card, { merchant: 'Lunch', category: 'dining', method: 'tap' }); put('income', 2200, bank, { merchant: 'Pay' }); put('refund', 3300, card, { merchant: 'Back', category: 'dining', method: 'tap' });
  put('expense', 8800, card, { merchant: 'Dinner', category: 'dining', method: 'tap', split: { mode: 'equal', mine: 1, people: [{ id: 'ben', cents: 4400, weight: 1 }] } });
  put('transfer', 5500, bank, { toId: cash }); put('transfer', 6600, bank, { toId: card }); put('transfer', 700, 'ben', { toId: bank }); put('adjustment', -900, cash); return { card, bank, cash };`;
/** Each amount in the list, with the kind of colour it has. */
const SHOWN = `const c = (x) => getComputedStyle(x).color; const probe = (k) => { const e = document.createElement('i'); e.className = k; document.body.append(e); const v = c(e); e.remove(); return v; };
  const names = { [probe('in')]: 'in', [probe('out')]: 'out', [probe('muted')]: 'grey' };
  return Object.fromEntries([...document.querySelectorAll('.entry .right > span')].map((x) => [x.textContent, names[c(x)] || 'plain']));`;

test('every entry’s amount is coloured by what it did', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); const ids = await app.run(SEED);
  await app.go('transactions');
  assert.deepEqual(await app.run(SHOWN), { 'S$11.00': 'out', 'S$44.00': 'out', '+S$22.00': 'in', '+S$33.00': 'in', 'S$55.00': 'grey', 'S$66.00': 'grey', 'S$7.00': 'grey', '−S$9.00': 'grey' });
  await app.go(`account/${ids.bank}`);
  assert.deepEqual(await app.run(SHOWN), { '+S$22.00': 'in', '+S$7.00': 'in', '−S$55.00': 'out', '−S$66.00': 'out' });
  await app.go(`account/${ids.cash}`); assert.deepEqual(await app.run(SHOWN), { '+S$55.00': 'in', '−S$9.00': 'out' });
  await openCard(app, 'UOB Preferred'); assert.deepEqual(await app.run(SHOWN), { '−S$11.00': 'out', '−S$88.00': 'out', '+S$33.00': 'in', '+S$66.00': 'in' });
  await app.go('account/ben'); assert.deepEqual(await app.run(SHOWN), { '+S$44.00': 'in', '−S$7.00': 'out' });
  // The colours follow the pair picked under Colours.
  await app.run(`const { setLook } = await import('/js/theme.js'); setLook({ money: 'red-blue' });`); await app.go('transactions');
  assert.equal((await app.run(SHOWN))['S$11.00'], 'out'); assert.deepEqual(app.errors, []);
}));

test('the first tab shows today’s date on a phone, and every label fits at every font size', { timeout: 60000 }, () => withApp(async (app) => {
  const date = await app.run(`const { today } = await import('/js/domain/dates.js'); const [, m, d] = today().split('-'); return d + '/' + m`);
  const first = () => app.run(`return document.querySelector('nav a').innerText.trim()`);
  assert.equal(await first(), date);
  assert.match(await app.run(`return document.querySelector('nav a').getAttribute('aria-label')`), /^Transactions, \d+ [A-Z][a-z]+$/);
  const sizes = {};
  for (const w of [320, 360, 375, 390, 430]) for (const size of ['xs', 's', '', 'l', 'xl']) {
    await app.size(w, 800);
    const [room, font] = await app.run(`document.documentElement.dataset.size = '${size}'; await tick(); const links = [...document.querySelectorAll('nav a')];
      links.forEach((a) => a.setAttribute('aria-current', 'page'));
      const gaps = links.map((a) => { const r = document.createRange(); r.selectNodeContents([...a.querySelectorAll('span')].find((x) => x.checkVisibility())); const t = r.getBoundingClientRect(); const b = a.getBoundingClientRect(); return Math.min(t.left - b.left, b.right - t.right); });
      return [Math.min(...gaps), parseFloat(getComputedStyle(links[0]).fontSize)]`);
    assert.ok(room >= (w < 360 ? 6 : 8), `${size || 'm'} at ${w} leaves ${room}px`); assert.ok(font >= 11, `${size || 'm'} at ${w} is ${font}px`); sizes[`${w}${size}`] = font;
  }
  assert.ok(sizes['390s'] < sizes['390'] && sizes['390'] < sizes['390l'], 'it follows the Font Size setting');
  await app.size(1280, 800, false); assert.equal(await first(), 'Transactions');
  // A new day, seen on coming back to the app.
  await app.size(390, 844); await app.run(`const Real = Date; window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + 864e5); } }; document.dispatchEvent(new Event('visibilitychange')); await tick();`);
  assert.notEqual(await first(), date); assert.deepEqual(app.errors, []);
}));

/** From the bottom of the title or tabs to the first thing under them, to its first words. Rows with a set height differ by a few pixels. */
const GAP = `const under = (x) => x?.checkVisibility() && x.getBoundingClientRect().height ? x.getBoundingClientRect().bottom : 0;
  const from = Math.max(under(document.querySelector('.bar')), under(document.querySelector('#title:not(.sr)')), under(document.getElementById('tabs')));
  let e = document.querySelector('main'); while (e.firstElementChild && !e.matches('p, h2, h3, dt, button, a, svg, li')) e = [...e.children].find((x) => x.getBoundingClientRect().height); return Math.round(e.getBoundingClientRect().top - from);`;

test('the first thing on a screen starts at the same place, with or without entries', { timeout: 60000 }, () => withApp(async (app) => {
  const check = async (when) => { const out = {}; for (const v of ['transactions', 'stats', 'accounts', 'miles', 'more', 'categories', 'finder', 'favourites']) { await app.go(v); out[v] = await app.run(GAP); } const all = Object.values(out); assert.ok(Math.max(...all) - Math.min(...all) <= 4, `${when}: ${JSON.stringify(out)}`); };
  await check('empty');
  await app.go('miles');
  assert.ok(await app.run(`const a = btn('Add Card').getBoundingClientRect().bottom; const s = [...document.querySelectorAll('main h2')].find((x) => x.textContent === 'Earn More'); return s.getBoundingClientRect().top - a`) >= 28);
  await addAccountsAndCards(app); await addExpense(app, '12'); await check('with entries');
  assert.deepEqual(app.errors, []);
}));

test('miles and statements read clearly', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '100', { daysAgo: 40 });
  assert.match(await app.go('miles'), /UOB Preferred Visa\s+S\$100\.00 owed\s+\d+\s+est\. miles/);
  await openCard(app, 'UOB Preferred', 'statements'); assert.equal(await app.run(`return document.getElementById('back').innerText.trim()`), 'UOB Preferred Visa');
  await app.size(320, 568); await app.run(`document.documentElement.dataset.size = 'xl'`); assert.ok(await app.overflow() <= 0);
  await app.size(390, 844); await app.run(`document.querySelector('.back').click(); await tick();`); assert.match(await app.run('return location.hash'), /^#card\//);
}));

test('the words in the bottom bar are evenly spaced, and stay put when you change tab', { timeout: 60000 }, () => withApp(async (app) => {
  const words = () => app.run(`await tick(); return [...document.querySelectorAll('nav a')].map((a) => { const r = document.createRange(); r.selectNodeContents([...a.querySelectorAll('span')].find((x) => x.checkVisibility())); const t = r.getBoundingClientRect(), i = a.querySelector('svg').getBoundingClientRect(); return { left: t.left, right: t.right, mid: (t.left + t.right) / 2, icon: (i.left + i.right) / 2, tap: a.getBoundingClientRect().width }; })`);
  for (const w of [320, 375, 393, 430]) for (const size of ['xs', '', 'xl']) {
    await app.size(w, 800); await app.run(`document.documentElement.dataset.size = '${size}'`); let first;
    for (const tab of ['transactions', 'accounts', 'more']) {
      await app.go(tab); const all = await words(); const gaps = all.slice(1).map((x, i) => x.left - all[i].right); const at = `${w} ${size} ${tab} ${gaps}`;
      assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 3, at); assert.ok(Math.abs(all[0].left - (w - all[4].right)) <= 2, at);
      assert.ok(all.every((x) => Math.abs(x.icon - x.mid) < 1 && x.tap >= 44), at);
      first ||= all; assert.ok(all.every((x, i) => Math.abs(x.icon - first[i].icon) < 0.5), at);
    }
  }
  assert.deepEqual(app.errors, []);
}));
