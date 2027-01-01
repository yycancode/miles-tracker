import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { palette, ownPalette, contrast, DEFAULTS } from '../public/js/domain/colour.js';
import { THEMES, MONEY, lookOf } from '../public/js/theme.js';

/** Every pair of colours that text is shown in, with the lowest contrast allowed. */
function weak(mode, over) {
  const c = { ...DEFAULTS[mode], ...over }; const out = [];
  const check = (text, on, min = 4.5) => { const r = contrast(c[text] || text, c[on] || on); if (r < min) out.push(`${mode} ${text} on ${on}: ${r.toFixed(2)}`); };
  const pages = mode === 'dark' ? ['bg', 'surface', 'press', 'd-bg', 'd-surface', 'd-press'] : ['bg', 'surface', 'press'];
  for (const p of [...pages, 'tint']) { check('warn', p, 4.3); check('accent', p); check('ink', p); check('muted', p); }
  for (const p of pages) { check('in', p, mode === 'dark' || p !== 'press' ? 4.5 : 4); check('out', p, mode === 'dark' || p !== 'press' ? 4.5 : 4); }
  for (const p of pages.filter((x) => !x.endsWith('press'))) { check('warn', p); check('edge-line', p, 3); }
  check('head-ink', 'head'); check('head-dim', 'head'); check('on-accent', 'button'); check('on-tag', 'tag'); check('#ffffff', 'toast'); check('toast-link', 'toast');
  return out;
}

test('the colours in the stylesheet are the ones the themes start from', () => {
  const css = readFileSync(new URL('../public/styles.css', import.meta.url), 'utf8');
  const light = css.slice(css.indexOf(':root {'), css.indexOf('[data-mode=dark]')); const dark = css.slice(css.indexOf('[data-mode=dark]'), css.indexOf('/* Category colours'));
  for (const [mode, part] of [['light', light], ['dark', dark]]) for (const [name, value] of Object.entries(DEFAULTS[mode])) assert.ok(part.includes(`--${name}: ${value};`), `${mode} ${name}`);
});

test('text is readable in every ready-made colour and every income and expense pair', () => {
  for (const [id] of THEMES) for (const [money] of MONEY) { const look = lookOf({ theme: id, money }); for (const mode of ['light', 'dark']) assert.deepEqual(weak(mode, look[mode]), [], `${id || 'navy'} with ${money || 'the usual amounts'}`); }
});

test('text is readable whatever colour someone picks', () => {
  const steps = [0, 51, 102, 153, 204, 255]; const hex = (n) => n.toString(16).padStart(2, '0');
  for (const r of steps) for (const g of steps) for (const b of steps) { const pick = `#${hex(r)}${hex(g)}${hex(b)}`; const p = ownPalette(pick); for (const mode of ['light', 'dark']) { assert.deepEqual(weak(mode, p[mode]), [], pick); assert.deepEqual([p[mode].head, p[mode].button], [pick, pick]); } }
});

test('a picked colour has white text, or black when it’s light', () => {
  assert.equal(ownPalette('#1c5a3a').light['head-ink'], '#ffffff');
  assert.equal(ownPalette('#FFEE00').dark['on-accent'], '#000000');
  assert.equal(ownPalette('#1c5a3a').light.accent, '#1c5a3a', 'small text is exact too when it can be read');
  assert.equal(palette('#1c5a3a').light.head, '#1c5a3a');
});

test('navy and anything unreadable in the settings use the normal colours', () => {
  for (const meta of [{}, { theme: 'gone' }, { theme: '#12' }, { theme: 'url(x)' }, { theme: 5, money: 'x', look: 'x' }]) assert.deepEqual(lookOf(meta), { look: '', light: {}, dark: {} });
  assert.equal(lookOf({ look: 'dark' }).look, 'dark');
});
