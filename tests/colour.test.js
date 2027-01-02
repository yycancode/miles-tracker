import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { palette, ownPalette, contrast, DEFAULTS } from '../public/js/domain/colour.js';
import { THEMES, MONEY, lookOf, themeId, themeName } from '../public/js/theme.js';

/** Every pair of colours that text is shown in, with the lowest contrast allowed. */
function weak(mode, over) {
  const c = { ...DEFAULTS[mode], ...over }; const out = [];
  const check = (text, on, min = 4.5) => { const r = contrast(c[text] || text, c[on] || on); if (r < min) out.push(`${mode} ${text} on ${on}: ${r.toFixed(2)}`); };
  const pages = mode === 'dark' ? ['bg', 'sheet'] : ['bg']; const fills = mode === 'dark' ? ['tint', 'press', 'sheet-tint', 'sheet-press'] : ['tint', 'press'];
  for (const p of [...pages, ...fills]) { check('ink', p); check('muted', p); }
  for (const p of [...pages, fills[0]]) { check('warn', p); check('in', p); check('out', p); }
  for (const p of pages) check('edge-line', p, 3);
  check('on-accent', 'button'); check('bg', 'warn'); check('#ffffff', 'toast');
  return out;
}

test('the colours in the stylesheet are the ones the themes start from', () => {
  const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
  const light = css.slice(css.indexOf(':root {'), css.indexOf('[data-mode=dark]')); const dark = css.slice(css.indexOf('[data-mode=dark]'), css.indexOf('/* Category colours'));
  for (const [mode, part] of [['light', light], ['dark', dark]]) for (const [name, value] of Object.entries(DEFAULTS[mode])) assert.ok(part.includes(`--${name}: ${value};`), `${mode} ${name}`);
});

test('graphite is the usual colour, with income in blue and expenses in red', () => {
  assert.deepEqual(THEMES[0].slice(0, 2), ['', 'Graphite']); assert.equal(DEFAULTS.light.button, THEMES[0][2]);
  assert.equal(palette(THEMES[0][2]).dark.button, DEFAULTS.dark.button);
  assert.equal(MONEY[0][1], 'Blue and Red'); for (const mode of ['light', 'dark']) assert.deepEqual(MONEY[0][2][mode], [DEFAULTS[mode].in, DEFAULTS[mode].out]);
  assert.equal(lookOf({ theme: 'navy' }).light.button, '#1b2f66'); assert.equal(lookOf({ money: 'blue-orange' }).light.out, '#bf3d0b');
  // Graphite had its own name before it became the usual colour.
  assert.equal(themeId('graphite'), ''); assert.equal(themeName('graphite'), 'Graphite'); assert.equal(themeName('navy'), 'Navy');
});

test('text is readable, and buttons stand out, in every ready-made colour and every income and expense pair', () => {
  for (const [id] of THEMES) for (const [money] of MONEY) { const look = lookOf({ theme: id, money }); for (const mode of ['light', 'dark']) {
    assert.deepEqual(weak(mode, look[mode]), [], `${id || 'graphite'} with ${money || 'the usual amounts'}`);
    const c = { ...DEFAULTS[mode], ...look[mode] }; assert.ok(contrast(c.button, c.bg) >= 3, `${id} button in ${mode}`);
  } }
});

test('text is readable whatever colour someone picks', () => {
  const steps = [0, 51, 102, 153, 204, 255]; const hex = (n) => n.toString(16).padStart(2, '0');
  for (const r of steps) for (const g of steps) for (const b of steps) { const pick = `#${hex(r)}${hex(g)}${hex(b)}`; const p = ownPalette(pick); for (const mode of ['light', 'dark']) { assert.deepEqual(weak(mode, p[mode]), [], pick); assert.equal(p[mode].button, pick); } }
});

test('a picked colour has white text, or black when it’s light, and an edge when it would vanish', () => {
  assert.equal(ownPalette('#1c5a3a').light['on-accent'], '#ffffff');
  assert.equal(ownPalette('#FFEE00').dark['on-accent'], '#000000');
  assert.equal(ownPalette('#ffffff').light['button-line'], DEFAULTS.light['edge-line']); assert.equal(ownPalette('#ffffff').dark['button-line'], 'transparent');
  assert.equal(ownPalette('#101010').dark['button-line'], DEFAULTS.dark['edge-line']);
});

test('anything unreadable in the settings uses the normal colours', () => {
  for (const meta of [{}, { theme: 'graphite' }, { theme: 'gone' }, { theme: '#12' }, { theme: 'url(x)' }, { theme: 5, money: 'x', look: 'x' }]) assert.deepEqual(lookOf(meta), { look: '', light: {}, dark: {} });
  assert.equal(lookOf({ look: 'dark' }).look, 'dark');
});
