import test from 'node:test';
import assert from 'node:assert/strict';
import { withApp, addAccountsAndCards, addExpense } from './browser.js';

const look = (app) => app.run(`const c = (q, k) => getComputedStyle(document.querySelector(q))[k];
  return { button: c('#add', 'backgroundColor'), page: c('body', 'backgroundColor'), mode: document.documentElement.dataset.mode, bar: document.querySelector('meta[name=theme-color]').content, out: document.querySelector('main .out') ? c('main .out', 'color') : null }`);
const open = (app) => app.run(`[...document.querySelectorAll('button.item')].find((x) => x.textContent.startsWith('Colours')).click(); await tick();`);

test('colours change at once, can be cancelled, and are remembered', { timeout: 60000 }, () => withApp(async (app) => {
  await addAccountsAndCards(app); await addExpense(app, '45'); await app.go('more');
  const usual = await look(app); assert.equal(usual.button, 'rgb(53, 58, 68)'); assert.equal(usual.mode, 'light');
  await open(app);
  await app.run(`top().querySelector('[name=theme][value=green]').click(); top().querySelector('[name=look][value=dark]').click();`);
  const tried = await look(app); assert.notEqual(tried.button, usual.button); assert.equal(tried.mode, 'dark');
  await app.run(`btn('Cancel').click(); await tick();`); assert.deepEqual(await look(app), usual);

  await open(app);
  await app.run(`top().querySelector('[name=theme][value=green]').click(); top().querySelector('[name=money][value=red-blue]').click(); btn('Done').click(); await tick();`);
  assert.match(await app.run('return text()'), /Colours\s+Green/);
  await app.go('transactions'); const green = await look(app);
  assert.deepEqual([green.button, green.bar, green.out], ['rgb(28, 90, 58)', '#ffffff', 'rgb(10, 98, 185)']);
  await app.reload(); await app.go('transactions'); assert.deepEqual(await look(app), green);

  // Automatic follows the device, and a fixed choice doesn't.
  await app.colours('dark'); await app.sleep(50); assert.equal((await look(app)).mode, 'dark');
  await app.go('more'); await open(app); await app.run(`top().querySelector('[name=look][value=light]').click(); btn('Done').click(); await tick();`);
  await app.reload(); assert.equal((await look(app)).mode, 'light');

  // Your own colour is used exactly, in light and dark, with black text on a pale one.
  await app.go('more'); await open(app); await app.run(`set(top().querySelector('[type=color]'), '#ffee00');`);
  assert.equal(await app.run(`return top().querySelectorAll('[name=theme]:checked').length`), 0);
  await app.run(`btn('Done').click(); await tick();`); assert.match(await app.run('return text()'), /Colours\s+Your Own/);
  const own = await look(app); assert.equal(own.button, 'rgb(255, 238, 0)');
  assert.equal(await app.run(`return getComputedStyle(document.querySelector('#add')).color`), 'rgb(0, 0, 0)');
  await app.run(`btn('Erase All Data').click(); await tick(); btn('Erase Everything').click(); await tick();`); await app.reload(); assert.equal((await look(app)).button, own.button);
  assert.deepEqual(app.errors, []);
}));

test('the page opens in your colours before the app has started', { timeout: 60000 }, () => withApp(async (app) => {
  await app.go('more'); await open(app); await app.run(`top().querySelector('[name=theme][value=plum]').click(); top().querySelector('[name=look][value=dark]').click(); btn('Done').click(); await tick();`);
  // early.js on its own, as if app.js were still loading.
  assert.deepEqual(await app.run(`const html = document.documentElement; const want = [html.dataset.mode, html.style.getPropertyValue('--button')];
    html.removeAttribute('style'); delete html.dataset.mode; const e = document.createElement('script'); e.src = '/js/early.js'; await new Promise((r) => { e.onload = r; document.head.append(e); });
    return [html.dataset.mode === want[0], html.style.getPropertyValue('--button') === want[1], want[0]]`), [true, true, 'dark']);
  assert.ok(await app.run(`const all = [...document.head.querySelectorAll('script')]; return all[0].src.endsWith('/js/early.js') && !all[0].type`));
}));

test('someone updating from before keeps a dark screen, and navy or nothing becomes graphite', { timeout: 60000 }, () => withApp(async (app) => {
  await app.run(`localStorage['mmt.meta'] = JSON.stringify({ theme: '', look: 'dark' }); localStorage['mmt.paint'] = JSON.stringify({ look: 'dark', light: {}, dark: { bg: '#123456', button: '#ff0000' } });`);
  await app.reload(); await app.go('more'); const now = await look(app);
  assert.deepEqual([now.mode, now.page, now.button], ['dark', 'rgb(19, 21, 23)', 'rgb(98, 106, 122)']);
  await app.run(`localStorage['mmt.meta'] = JSON.stringify({ theme: 'graphite' });`); await app.reload(); await app.go('more'); await open(app);
  assert.equal(await app.run(`return top().querySelector('[name=theme]:checked').parentElement.textContent`), 'Graphite');
}));

test('the Colours screen fits and is easy to tap at every size', { timeout: 60000 }, () => withApp(async (app) => {
  for (const size of ['', 'xl']) for (const width of [320, 390, 820]) {
    await app.size(width, 844); await app.go('more'); await app.run(`document.documentElement.dataset.size = '${size}'`); await open(app);
    assert.ok(await app.overflow() <= 0, `${size} ${width}`);
    assert.deepEqual(await app.run(`return [...top().querySelectorAll('.themes label, .choice, .segmented label, [type=color]')].filter((x) => { const r = x.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).length`), 0, `${size} ${width}`);
    await app.shot(`colours-${size || 'm'}-${width}`); await app.run(`btn('Cancel').click(); await tick();`);
  }
}));
