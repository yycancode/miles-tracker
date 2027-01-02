// Drives the real app in headless Chrome. Each call uses its own server, port and empty profile.
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SERVE = fileURLToPath(new URL('../../scripts/serve.js', import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((r) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
async function until(what, fn) {
  for (const end = Date.now() + 15000; Date.now() < end; await sleep(50)) {
    try { const v = await fn(); if (v) return v; } catch { /* not ready yet */ }
  }
  throw new Error(`Timed out waiting for ${what}`);
}

// Helpers available inside every run() snippet.
const IN_PAGE = `
const top = () => [...document.querySelectorAll('dialog[open]')].at(-1) || document;
const tick = () => new Promise((r) => setTimeout(r, 60));
const btn = (t) => { const b = [...top().querySelectorAll('button')].find((x) => x.textContent.trim() === t || (x.querySelector('small') && x.firstElementChild.textContent === t)); if (!b) throw Error('No button: ' + t); return b; };
const ctl = (l) => { const e = [...top().querySelectorAll('label')].find((x) => x.textContent.trim().startsWith(l)); if (!e) { const n = top().querySelector('input[aria-label^="' + l + '"]'); if (n) return n; throw Error('No field: ' + l); } return e.htmlFor ? document.getElementById(e.htmlFor) : e.querySelector('input'); };
const set = (l, v) => { const e = typeof l === 'string' ? ctl(l) : l; e.value = v; for (const n of ['input', 'change']) e.dispatchEvent(new Event(n, { bubbles: true })); };
const choose = (t) => { const e = [...top().querySelectorAll('.pay, .cat-key, .subs .chip')].find((x) => (x.getAttribute('aria-label') || x.textContent).includes(t)); if (!e) throw Error('No choice: ' + t); if (e.getAttribute('aria-pressed') !== 'true') e.click(); };
const text = () => document.querySelector('.page').innerText;`;

export async function withApp(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'miles-e2e-'));
  const downloads = join(dir, 'downloads'); mkdirSync(downloads);
  const port = await freePort();
  const server = spawn(process.execPath, [SERVE], { env: { ...process.env, PORT: port }, stdio: 'ignore' });
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  const exited = new Promise((r) => { chrome.once('exit', r); chrome.once('error', r); });
  let ws;
  try {
    const debug = await until('Chrome', () => readFileSync(join(dir, 'profile/DevToolsActivePort'), 'utf8').split('\n')[0]);
    const target = await until('a tab', async () => (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find((t) => t.type === 'page'));
    await until('the server', async () => (await fetch(`http://localhost:${port}/`)).ok);
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let n = 0; const waiting = new Map(); const errors = [];
    ws.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.id) { const [ok, no] = waiting.get(m.id); waiting.delete(m.id); if (m.error) no(new Error(m.error.message)); else ok(m.result); return; }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
    };
    const send = (method, params = {}) => new Promise((ok, no) => { const id = ++n; waiting.set(id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); });
    const run = async (code) => {
      const r = await send('Runtime.evaluate', { expression: `(async () => {${IN_PAGE}\n${code}\n})()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description}\nin: ${code}`);
      return r.result.value;
    };
    const ready = () => until('the app', () => run(`return document.readyState === 'complete' && document.querySelector('main').children.length > 0 && !document.querySelector('noscript')`));
    let wanted;
    const app = {
      errors, downloads, run, ready, sleep, until,
      go: async (view) => { await run(`const was = location.hash; const moved = new Promise((r) => addEventListener('hashchange', r, { once: true })); location.hash = '${view}'; if (location.hash !== was) await moved; await tick();`); return run('return text()'); },
      /** Stats opens on budgets, so this shows spending and returns its text. */
      spending: async () => { await app.go('stats'); await run(`btn('Expenses').click(); await tick();`); return run('return text()'); },
      /** Stops the page's clock at one moment, for screens that depend on the day. */
      clock: (iso) => run(`window.RealDate ||= Date; const at = RealDate.parse('${iso}'); window.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } };`),
      size: (width, height, mobile = true) => { wanted = width; return send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1.5, mobile }); },
      /** Movement is off unless asked for, so tests don't depend on timing. */
      colours: (value, movement = 'reduce') => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }, { name: 'prefers-reduced-motion', value: movement }] }),
      reload: async () => { await run('window.stale = true'); await send('Page.reload'); await until('reload', () => run('return !window.stale')); await ready(); },
      /** A real key press, such as Tab, Enter or ArrowDown. */
      key: async (key) => { const code = { Tab: 9, Enter: 13, ArrowDown: 40, ' ': 32 }[key]; const text = { Enter: '\r', ' ': ' ' }[key]; for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: code, ...(type === 'keyDown' && text ? { text } : {}) }); },
      mouse: (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }),
      offline: async () => { server.kill(); await until('the server to stop', async () => { try { await fetch(`http://localhost:${port}/`); return false; } catch { return true; } }); },
      chooseFile: async (path) => { const { root } = await send('DOM.getDocument'); const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' }); await send('DOM.setFileInputFiles', { nodeId, files: [path] }); },
      shot: async (name) => { if (!process.env.SHOTS) return; mkdirSync(process.env.SHOTS, { recursive: true }); const { data } = await send('Page.captureScreenshot'); writeFileSync(join(process.env.SHOTS, `${name}.png`), Buffer.from(data, 'base64')); },
      // Compared with the requested width, because phone browsers widen the page to fit what overflows.
      overflow: () => run(`const d = document.querySelector('dialog[open]'); return Math.max(document.documentElement.scrollWidth - ${wanted}, d ? d.scrollWidth - d.clientWidth : 0)`),
    };
    for (const d of ['Page', 'Runtime', 'Log', 'DOM']) await send(`${d}.enable`);
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
    await app.size(390, 844); await app.colours('light');
    await send('Page.navigate', { url: `http://localhost:${port}/` });
    await ready();
    await fn(app);
  } finally {
    ws?.close(); server.kill(); chrome.kill(); await exited;
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

/** The app starts without categories, so tests add the ones earlier versions had. */
export const addCategories = (app) => app.run(`const { store } = await import('/js/model.js'); const { seedCategories } = await import('/js/domain/categories.js'); store.put(...seedCategories().flatMap((c) => ['categories', c]));`);

/** Sets up two accounts and three cards through the forms. */
export async function addAccountsAndCards(app) {
  await addCategories(app);
  await app.go('accounts');
  await app.run(`btn('Add Account').click(); set('Name', 'Test <b>Bank</b>'); set('Current Balance', '5,000.50'); btn('Save').click();`);
  await app.run(`btn('Add Account').click(); set('Name', 'Cash'); set('Type', 'cash'); set('Current Balance', '100'); btn('Save').click();`);
  await app.go('miles');
  for (const [id, day] of [['uob-pv', 11], ['citi-rewards', 20], ['uob-prvi', 5]]) await app.run(`btn('Add Card').click(); set('Card Type', '${id}'); set('Statement Day', '${day}'); btn('Save').click();`);
}

/** Opens one card's page, or its statements, and returns the text. */
export const openCard = async (app, name, page = 'card') => app.go(`${page}/${await app.run(`return JSON.parse(localStorage['mmt.data']).cards.find((c) => !c.deleted && c.name.startsWith('${name}')).id`)}`);

export const addExpense = (app, amount, { merchant = 'Shop', daysAgo = 0, how = 'tap', payWith = 'UOB Preferred', category, save = true } = {}) => app.run(`
  const d = await import('/js/domain/dates.js');
  document.getElementById('add').click();
  set(top().querySelector('.amount'), '${amount}'); set('Merchant', ${JSON.stringify(merchant)}); set('Date', d.addDays(d.today(), ${-daysAgo}));
  ${category ? `choose('${category}');` : ''}
  choose('${payWith}'); top().querySelector('[name=method][value=${how}]')?.click();
  ${save ? `btn('Save').click(); if (document.querySelector('dialog[open]')) throw Error(top().querySelector('.error').textContent);` : ''}`);
