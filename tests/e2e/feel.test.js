// How the app feels to use: few taps, sheets that can be pulled down, movement that can be turned off, and nothing covered.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

/** Drags with a real pointer, in steps, as a finger would. */
const pull = async (app, by) => {
  const [x, y] = await app.run(`const r = top().querySelector('header h2').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`);
  await app.mouse('mousePressed', x, y);
  for (let i = 1; i <= 6; i++) { await app.mouse('mouseMoved', x, y + by * i / 6); await app.sleep(30); }
  await app.sleep(150); await app.mouse('mouseReleased', x, y + by);
  await app.sleep(500);
};
const openSheets = (app) => app.run(`return [...document.querySelectorAll('dialog[open]')].map((d) => d.getAttribute('aria-label'))`);

test('a usual expense takes the amount and three taps, and another can follow', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.run(`document.getElementById('add').click(); await tick(); for (const k of ['1', '2']) btn(k).click(); [...top().querySelectorAll('.often .cat-key')][1].click(); await tick(); [...top().querySelectorAll('.choice')][0].querySelector('input').click(); btn('Save').click(); await tick();`);
  assert.deepEqual(await openSheets(app), []);
  assert.match(await app.go('transactions'), /12\.00/);
  // Save and Add Another keeps the day.
  await app.run(`document.getElementById('add').click(); await tick(); set(top().querySelector('.amount'), '7'); btn('Yesterday').click(); btn('Save and Add').click(); await tick();`);
  assert.deepEqual(await openSheets(app), ['Add Entry']);
  assert.deepEqual(await app.run(`const d = await import('/js/domain/dates.js'); return [top().querySelector('.amount').value, ctl('Date').value === d.addDays(d.today(), -1), document.activeElement.className]`), ['', true, 'amount']);
  await app.run(`btn('Cancel').click(); await tick();`);
  // Yesterday can be in another month, so look at what was saved.
  assert.equal(await app.run(`const d = await import('/js/domain/dates.js'); return JSON.parse(localStorage['mmt.data']).txns.find((t) => t.amountCents === 700).date === d.addDays(d.today(), -1)`), true);
  assert.deepEqual(app.errors, []);
}));

test('sheets pull down to close, and ask before losing what you typed', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await app.colours('light', 'no-preference');
  const add = async () => { await app.run(`document.getElementById('add').click()`); await app.sleep(500); };
  await add(); await pull(app, 60);
  assert.deepEqual(await openSheets(app), ['Add Entry'], 'a short pull springs back');
  assert.equal(await app.run(`return Math.round(top().getBoundingClientRect().bottom)`), 844);
  await pull(app, 260);
  assert.deepEqual(await openSheets(app), []);
  assert.equal(await app.run(`return document.querySelectorAll('dialog').length`), 0, 'nothing is left behind');
  await add(); await app.run(`btn('5').click()`); await pull(app, 260);
  assert.deepEqual(await openSheets(app), ['Add Entry', 'Discard your changes?']);
  await app.run(`btn('Cancel').click()`); await app.sleep(450);
  assert.equal(await app.run(`return top().querySelector('.amount').value`), '5');
  await pull(app, 260); await app.run(`btn('Discard').click()`); await app.sleep(500);
  assert.deepEqual(await openSheets(app), []);
  assert.deepEqual(app.errors, []);
}));

test('movement follows the Reduce Motion setting, and back returns to your place', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  for (let i = 0; i < 14; i++) await addExpense(app, String(10 + i), { daysAgo: i % 2 });
  const running = `document.getAnimations().length`;
  const moves = async () => {
    await app.go('transactions'); await app.sleep(500);
    const sheet = await app.run(`document.getElementById('add').click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const n = ${running}; btn('Cancel').click(); return n`); await app.sleep(500);
    await app.go('miles'); await app.sleep(100);
    const page = await app.run(`document.querySelector('.card-row').click(); await new Promise((r) => setTimeout(r, 150)); return ${running}`); await app.sleep(500);
    return [sheet > 0, page > 0];
  };
  assert.deepEqual(await moves(), [false, false]);
  await app.colours('light', 'no-preference');
  assert.deepEqual(await moves(), [true, true]);
  // Scroll down, open a card, and come back to the same place.
  await app.size(390, 320); await app.go('miles'); await app.sleep(500);
  const at = await app.run(`window.scrollTo(0, 120); await new Promise((r) => setTimeout(r, 200)); return scrollY`);
  assert.ok(at > 50);
  await app.run(`document.querySelectorAll('.card-row')[1].click()`); await app.sleep(600); assert.equal(await app.run('return scrollY'), 0);
  await app.run(`document.querySelector('#back button').click()`); await app.sleep(600); assert.equal(await app.run('return scrollY'), at);
  assert.deepEqual(app.errors, []);
}));

test('the bar never covers the end of a screen, and everything is big enough to tap', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  for (let i = 0; i < 9; i++) await addExpense(app, String(1000 + i), { daysAgo: i % 3 });
  for (const width of [320, 390]) {
    await app.size(width, 700);
    // The whole keypad fits, down to the smallest iPhone, without scrolling.
    for (const height of [568, 844]) { await app.size(width, height); assert.ok(await app.run(`document.getElementById('add').click(); await tick(); const b = top().querySelector('.dock-body'); const fits = b.scrollHeight <= b.clientHeight && top().querySelector('.amount').getBoundingClientRect().bottom <= top().querySelector('.dock').getBoundingClientRect().top; btn('Cancel').click(); await tick(); return fits`), `keypad at ${width} by ${height}`); }
    await app.size(width, 700);
    for (const view of ['transactions', 'stats', 'accounts', 'miles', 'more']) {
      await app.go(view); await app.run(`window.scrollTo(0, 99999); await tick();`);
      assert.ok(await app.run(`return document.querySelector('main').getBoundingClientRect().bottom <= document.getElementById('add').getBoundingClientRect().top`), `${view} at ${width}`);
      const small = await app.run(`return [...document.querySelectorAll('button, main a, nav a')].filter((x) => x.checkVisibility() && !x.closest('.hint, .trend') && (x.getBoundingClientRect().height < 43.5 || x.getBoundingClientRect().width < 24)).map((x) => x.textContent.trim() || x.getAttribute('aria-label'))`);
      assert.deepEqual(small, [], `${view} at ${width}`);
    }
  }
}));

test('text has enough contrast in light and dark', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await addExpense(app, '650'); await addExpense(app, '20', { category: 'Groceries', daysAgo: 1, payWith: 'Cash' });
  await app.go('stats'); await app.run(`btn('Budget').click(); btn('Set Budgets').click(); set('Everything', '100'); btn('Save').click(); await tick();`);
  await app.run(`document.querySelectorAll('.toast').forEach((x) => x.remove())`);
  const weak = `
    const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
    const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const base = (el) => { const up = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); const c = s.backgroundColor; up.push(rgba(c)); if (e.localName === 'dialog') break; } return up.reverse().reduce((b, c) => over(c, b), [255, 255, 255]); };
    const root = top() === document ? document.body : top(); const out = [];
    for (const el of root.querySelectorAll('*')) {
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !el.checkVisibility({ opacityProperty: true }) || el.closest('.cell, option, svg, :disabled')) continue;
      const s = getComputedStyle(el); const b = base(el); const f = over(rgba(s.color), b); const [x, y] = [lum(f), lum(b)].sort((p, q) => q - p); const ratio = (x + .05) / (y + .05);
      const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && s.fontWeight >= 700);
      if (ratio < (large ? 3 : 4.5)) out.push(ratio.toFixed(2) + ' ' + el.textContent.trim().slice(0, 30));
    }
    return [...new Set(out)];`;
  const card = await app.run(`return JSON.parse(localStorage['mmt.data']).cards[0].id`);
  for (const mode of ['light', 'dark', 'light #ffee00', 'dark #ffee00', 'dark #101010', 'light #ff5fa2']) {
    await app.colours(mode.split(' ')[0]); await app.run(`const { setLook } = await import('/js/theme.js'); setLook({ theme: '${mode.split(' ')[1] || ''}' });`);
    for (const view of ['transactions', 'stats', 'accounts', 'miles', 'more', 'finder', `card/${card}`, 'category/groceries']) { await app.go(view); assert.deepEqual(await app.run(weak), [], `${view} in ${mode}`); }
    await app.run(`document.getElementById('add').click(); await tick(); set(top().querySelector('.amount'), '5');`); assert.deepEqual(await app.run(weak), [], `keypad in ${mode}`);
    await app.run(`btn('Next').click(); await tick();`); assert.deepEqual(await app.run(weak), [], `categories in ${mode}`);
    await app.run(`pick('Account'); await tick();`); assert.deepEqual(await app.run(weak), [], `cards in ${mode}`);
    await app.run(`btn('Cancel').click(); await tick();`);
  }
}));

test('a category can be added while adding an entry, without losing it', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  await app.run(`document.getElementById('add').click(); await tick(); for (const k of ['9', '.', '5']) btn(k).click(); btn('Next').click(); await tick(); btn('New Category').click(); await tick();
    const box = top().querySelector('[name=icon]').closest('[role=radiogroup]').getBoundingClientRect(); const spots = [...top().querySelectorAll('[name=icon]')].map((x) => x.getBoundingClientRect());
    if (box.width < 300 || spots.some((r) => r.width < 44 || r.height < 44 || r.bottom > box.bottom + 1) || new Set(spots.map((r) => Math.round(r.left) + ',' + Math.round(r.top))).size !== spots.length) throw Error('icon choices overlap');
    set('Name', 'Pet food'); if (ctl('Counts for Miles').value !== 'dining') throw Error('guess: ' + ctl('Counts for Miles').value);
    set('Counts for Miles', 'shopping'); top().querySelector('[name=icon][value=pet]').click(); top().querySelector('[name=tone][value=teal]').click(); btn('Save').click(); await tick();`);
  assert.deepEqual(await app.run(`return [top().querySelector('.amount').value, top().querySelector('[data-panel=category] .name').textContent, top().querySelector('[data-panel=category] .tile').classList.contains('tone-teal'), top().querySelector('[data-panel=account]').getAttribute('aria-expanded')]`), ['9.5', 'Pet food', true, 'true']);
  await app.run(`btn('Save').click(); await tick();`);
  assert.match(await app.go('transactions'), /Pet food\s+UOB Preferred Visa\s+S\$9\.50/);
  await app.reload();
  assert.deepEqual(await app.run(`const c = JSON.parse(localStorage['mmt.data']).categories.find((x) => x.name === 'Pet food'); return [c.icon, c.tone, c.milesType]`), ['pet', 'teal', 'shopping']);
  // It shows in Stats with the same colour.
  await app.go('stats'); assert.ok(await app.run(`return !!document.querySelector('.pie .tone-teal') && !!document.querySelector('.breakdown .badge.tone-teal')`));
  assert.deepEqual(app.errors, []);
}));

test('a card shows only what’s late as overdue, and the budget row opens budgets', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app);
  // Citi closes on the 20th and is due 25 days later, so these land on a late bill and on a later one.
  const spend = (days, cents) => `store.put('txns', { id: 'd${days}', type: 'expense', amountCents: ${cents}, date: addDays(today(), -${days}), accountId: citi, category: 'dining', method: 'tap', createdAt: 1 });`;
  const late = await app.run(`const { store, model } = await import('/js/model.js'); const { addDays, today } = await import('/js/domain/dates.js'); const { money } = await import('/js/domain/money.js');
    const citi = model().cards.find((c) => c.name.startsWith('Citi')).id; ${spend(95, 9500)} ${spend(40, 7000)} ${spend(32, 4000)} store.put('budgets', { id: 'budget:_total', category: '_total', limitCents: 100000 });
    return money(model().cards.find((c) => c.id === citi).statements.filter((s) => s.status === 'overdue').reduce((n, s) => n + s.remainingCents, 0));`);
  const page = await app.go('accounts');
  assert.ok(page.includes(`${late} overdue`), `${late}: ${page}`);
  await app.go('transactions'); await app.run(`[...document.querySelectorAll('.status a')].find((x) => x.textContent.startsWith('Budget')).click(); await tick();`);
  assert.equal(await app.run(`return btn('Budget').getAttribute('aria-pressed')`), 'true');
  assert.deepEqual(app.errors, []);
}));
