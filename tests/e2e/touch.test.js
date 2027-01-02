// What fingers notice: dropdowns that open once, swiping back, the bottom bar, outlines, and amounts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense, openCard } from './browser.js';

const focusKey = (app) => app.run(`return document.activeElement?.dataset?.key || ''`);

test('a dropdown that redraws the screen is focused again only for keyboards', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.go('stats');
  // A finger: iPhones open a dropdown again when it's given focus.
  const choose = (v) => app.run(`const s = document.querySelector('[data-key=span]'); s.focus(); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); await tick();`);
  await app.mouse('mousePressed', 195, 400); await app.mouse('mouseReleased', 195, 400);
  await choose('year'); assert.equal(await focusKey(app), '');
  await app.key('Tab'); await choose('month'); assert.equal(await focusKey(app), 'span');
  assert.deepEqual(app.errors, []);
}));

test('swiping back never animates a second time, and Back leaves no extra step behind', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.colours('light', 'no-preference'); await app.size(390, 320);
  await app.run(`window.moves = 0; const real = document.startViewTransition.bind(document); document.startViewTransition = (f) => { window.moves++; return real(f); };`);
  const moves = () => app.run('const n = window.moves; window.moves = 0; return n'); const at = () => app.run('return [location.hash.split("/")[0], scrollY]');
  await app.go('miles'); await app.sleep(300); await moves();
  await app.run(`window.scrollTo(0, 120); await new Promise((r) => setTimeout(r, 200));`); const [, y] = await at(); assert.ok(y > 50);
  const open = async () => { await app.run(`document.querySelectorAll('.card-row')[1].click()`); await app.sleep(500); };
  await open(); assert.equal(await moves(), 1, 'a tapped link');
  // What the phone does at the end of its own swipe.
  await app.run('history.back()'); await app.sleep(500); assert.deepEqual([await moves(), await at()], [0, ['#miles', y]]);
  await app.run('history.forward()'); await app.sleep(500); assert.equal(await moves(), 0); assert.equal((await at())[0], '#card');
  const steps = await app.run('return history.length');
  await app.run(`document.querySelector('#back button').click()`); await app.sleep(500); assert.deepEqual([await moves(), await at()], [1, ['#miles', y]]);
  assert.equal(await app.run('return history.length'), steps);
  await app.run('history.back()'); await app.sleep(500); assert.notEqual((await at())[0], '#card');
  // Statements are two levels down, and a page opened straight from a link still has a way up.
  await app.go('miles'); await openCard(app, 'Citi'); await app.run(`[...document.querySelectorAll('main a')].find((x) => x.hash.startsWith('#statements')).click()`); await app.sleep(500);
  await app.run(`document.querySelector('#back button').click()`); await app.sleep(500); assert.equal((await at())[0], '#card');
  await app.reload(); await app.run(`document.querySelector('#back button').click()`); await app.sleep(500); assert.equal((await at())[0], '#miles');
  await app.go('more'); await openCard(app, 'Citi'); await app.run(`document.querySelector('#back button').click()`); await app.sleep(500); assert.equal((await at())[0], '#miles');
  assert.deepEqual(app.errors, []);
}));

test('five equal tabs, with + floating above them and never over the last row', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); for (let i = 0; i < 9; i++) await addExpense(app, String(1000 + i), { daysAgo: i % 3 });
  for (const size of ['xs', 's', '', 'l', 'xl']) for (const width of [320, 390, 430]) {
    await app.size(width, 700); await app.go('transactions');
    const r = await app.run(`document.documentElement.dataset.size = '${size}'; await tick(); window.scrollTo(0, 99999); await tick();
      const links = [...document.querySelectorAll('nav a')]; const w = links.map((x) => x.getBoundingClientRect().width); const add = document.getElementById('add').getBoundingClientRect(); const nav = document.getElementById('nav').getBoundingClientRect();
      return { spread: Math.max(...w) - Math.min(...w), all: nav.width, cut: links.filter((a) => a.querySelector('span').getBoundingClientRect().width > a.getBoundingClientRect().width - 2).map((a) => a.textContent),
        above: add.bottom <= nav.top, right: innerWidth - add.right, last: document.querySelector('main').getBoundingClientRect().bottom <= add.top, big: add.width }`);
    const where = `${size || 'm'} at ${width}`;
    assert.ok(r.spread < 1 && r.all === width && r.above && r.right >= 8 && r.right <= 24 && r.last && r.big >= 48, `${where} ${JSON.stringify(r)}`); assert.deepEqual(r.cut, [], where);
  }
  await app.size(1280, 800, false); assert.ok(await app.run(`const a = document.getElementById('add').getBoundingClientRect(); return a.top < 60 && a.right < 260 && document.getElementById('add').innerText.includes('Add Entry')`));
  assert.deepEqual(app.errors, []);
}));

test('buttons and choices have no outline, and the ring is only for keyboards', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.go('accounts');
  const clear = `const see = (c) => !/, 0\\)$|transparent/.test(c); const bare = (x) => { const s = getComputedStyle(x); return !(parseFloat(s.borderTopWidth) && see(s.borderTopColor)) && s.boxShadow === 'none' && s.outlineStyle === 'none'; };`;
  assert.deepEqual(await app.run(`${clear} return [...document.querySelectorAll('main .btn')].filter((x) => !bare(x)).map((x) => x.textContent)`), []);
  await app.mouse('mousePressed', 195, 400); await app.mouse('mouseReleased', 195, 400);
  await app.run(`[...top().querySelectorAll('#add')].at(0)?.click() ?? document.getElementById('add').click(); await tick();`);
  assert.deepEqual(await app.run(`${clear} const on = top().querySelector('.segmented :checked'); on.focus(); return [...top().querySelectorAll('.btn, .segmented span, .icon-btn')].filter((x) => !bare(x)).map((x) => x.textContent)`), []);
  assert.ok(await app.run(`const s = getComputedStyle(top().querySelector('.segmented :checked + span')); const d = document.createElement('i'); d.style.background = 'var(--button)'; document.body.append(d); return s.backgroundColor === getComputedStyle(d).backgroundColor`));
  await app.key('Tab');
  assert.notEqual(await app.run(`const a = document.activeElement; return getComputedStyle(a.matches('.segmented input') ? a.nextElementSibling : a).outlineStyle`), 'none');
  assert.deepEqual(app.errors, []);
}));

test('Assets, Liabilities and Total, in red below zero whatever colours are chosen, and S$ on amounts', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '88');
  const top3 = () => app.run(`return [...document.querySelectorAll('.totals > div')].map((x) => [x.children[0].textContent, x.children[1].textContent, x.children[1].classList.contains('warn')])`);
  await app.go('accounts'); assert.deepEqual(await top3(), [['Assets', 'S$5,100.50', false], ['Liabilities', 'S$88.00', false], ['Total', 'S$5,012.50', false]]);
  assert.deepEqual(await app.run(`return [...document.querySelectorAll('.totals dd')].slice(0, 2).map((x) => getComputedStyle(x).color)`), ['rgb(10, 98, 185)', 'rgb(185, 28, 28)'], 'assets in blue, liabilities in red');
  await addExpense(app, '6000', { payWith: 'Cash' }); await app.go('accounts');
  assert.deepEqual(await top3(), [['Assets', '−S$899.50', true], ['Liabilities', 'S$88.00', false], ['Total', '−S$987.50', true]]);
  for (const money of ['', 'green-red', 'red-blue', 'green-plain']) assert.equal(await app.run(`const { setLook } = await import('/js/theme.js'); setLook({ money: '${money}' }); return getComputedStyle(document.querySelector('.totals dd')).color`), 'rgb(185, 28, 28)', money);
  await app.go('transactions');
  for (const tab of ['Daily', 'Weekly', 'Monthly']) assert.deepEqual(await app.run(`btn('${tab}').click(); await tick(); document.querySelectorAll('details').forEach((d) => { d.open = true; });
    return [...document.querySelectorAll('main .num:not(.date)')].flatMap((x) => x.children.length ? [...x.children] : [x]).map((x) => x.textContent).filter((x) => /\\d\\.\\d\\d$/.test(x) && !x.includes('S$'))`), [], tab);
  assert.match(await app.run(`btn('Daily').click(); await tick(); return text()`), /Shop\s+Other, Cash\s+S\$6,000\.00/);
  assert.deepEqual(app.errors, []);
}));
