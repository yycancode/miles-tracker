// Version 3.6: budgets come first in Stats, and say how you're doing and what each day has left.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards } from './browser.js';

// The same day for every run: 21 January 2027, midday in Singapore.
const SEED = `const { store } = await import('/js/model.js'); const card = store.state.cards[0].id; const put = (id, amountCents, date, category) => store.put('txns', { id, type: 'expense', amountCents, date, accountId: card, category, method: 'tap', createdAt: 1 });
  put('a', 80000, '2027-01-05', store.state.categories[0].id); put('b', 26320, '2027-01-20', store.state.categories[1].id); store.put('budgets', { id: 'budget:_total', category: '_total', limitCents: 200000 }, 'budgets', { id: 'budget:x', category: store.state.categories[0].id, limitCents: 90000 }); await tick();`;
const text = `return document.getElementById('main').innerText.replace(/\\s+/g, ' ')`;

test('budgets open first, with the average by today and an amount for each day', { timeout: 60000 }, () => withApp(async (app) => {
  await app.clock('2027-01-21T04:00:00Z'); await addAccountsAndCards(app); await app.run(SEED); await app.go('stats');
  assert.deepEqual(await app.run(`return [...document.querySelectorAll('#tabs button')].map((x) => [x.textContent, x.getAttribute('aria-pressed')])`), [['Budget', 'true'], ['Expenses', 'false'], ['Income', 'false']]);
  const all = await app.run(text);
  // 2,000 x 21/31 = 1,354.84. 936.80 left over 11 days = 85.16.
  for (const part of ['Everything S$1,063.20 of S$2,000.00', 'S$936.80 left', 'S$291.64 under average', 'From Today to 31 Jan S$85.16 a day']) assert.ok(all.includes(part), `${part}: ${all}`);
  const at = await app.run(`const m = document.querySelector('.pace-line').getBoundingClientRect(); const b = document.querySelector('.total .meter').getBoundingClientRect(); return [(m.left + m.width / 2 - b.left) / b.width, !document.querySelector('.total').innerText.includes('by today'), document.querySelectorAll('.pace-line').length, parseFloat(getComputedStyle(document.querySelector('.total strong')).fontSize), parseFloat(getComputedStyle(document.querySelector('.budget-row:not(.total) strong')).fontSize)]`);
  assert.ok(Math.abs(at[0] - 21 / 31) < 0.01, String(at)); assert.equal(at[1], true); assert.equal(at[2], 1); assert.ok(at[3] > at[4]);
  assert.equal(await app.run(`const left = (q) => Math.round(document.querySelector(q).getBoundingClientRect().left); return left('.total > p > span') - left('.total strong')`), 0, 'what’s left starts at the left edge');
  // Other months: nothing to pace in a past one, and a plain daily amount in a later one.
  await app.run(`document.querySelector('[aria-label=Earlier]').click(); await tick();`); assert.equal(await app.run(`return !!document.querySelector('.pace-line')`), false); assert.doesNotMatch(await app.run(text), /a day|average/);
  await app.run(`for (const n of [1, 2]) { document.querySelector('[aria-label=Later]').click(); await tick(); }`); assert.match(await app.run(text), /From 1 Feb to 28 Feb S\$71\.42 a day/); assert.equal(await app.run(`return !!document.querySelector('.pace-line')`), false);
  assert.deepEqual(app.errors, []);
}));

test('over budget and the last day read right, and it fits every size', { timeout: 90000 }, () => withApp(async (app) => {
  await app.clock('2027-01-21T04:00:00Z'); await addAccountsAndCards(app); await app.run(SEED); await app.go('stats');
  for (const [w, h] of [[320, 568], [390, 844], [820, 1180], [1440, 900]]) for (const size of ['xs', '', 'xl']) for (const day of ['01', '21', '31']) {
    await app.size(w, h); await app.clock(`2027-01-${day}T04:00:00Z`); await app.run(`document.documentElement.dataset.size = '${size}'; const { store } = await import('/js/model.js'); store.put('budgets', { id: 'budget:_total', category: '_total', limitCents: 200000 }); await tick();`);
    assert.ok(await app.overflow() <= 0); assert.deepEqual(await app.run(`const W = document.querySelector('.budget-row.total').getBoundingClientRect(); return [...document.querySelectorAll('.total *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.left < W.left - 1 || r.right > W.right + 2); }).map((x) => x.className + x.textContent)`), [], `${w} ${size} ${day}`);
  }
  assert.match(await app.run(text), /Left for Today S\$936\.80/);
  await app.clock('2027-01-21T04:00:00Z'); await app.run(`const { store } = await import('/js/model.js'); store.put('budgets', { id: 'budget:_total', category: '_total', limitCents: 100000 }); await tick();`);
  const all = await app.run(text); assert.match(all, /S\$63\.20 over/); assert.match(all, /From Today to 31 Jan S\$0\.00 a day/); assert.deepEqual(app.errors, []);
}));
