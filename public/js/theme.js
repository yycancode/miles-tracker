// The look each person chooses: main colour, income and expense colours, and light or dark. Remembered on the device, like Font Size.
import { palette, ownPalette, isHex } from './domain/colour.js';

/** Ready-made main colours. Graphite is the one in styles.css, so it changes nothing. */
export const THEMES = [['', 'Graphite', '#353a44'], ['navy', 'Navy', '#1b2f66'], ['blue', 'Blue', '#1d4fbf'], ['teal', 'Teal', '#0f5f66'], ['green', 'Green', '#1c5a3a'], ['purple', 'Purple', '#4f2d8c'], ['plum', 'Plum', '#7a1f5c'], ['maroon', 'Maroon', '#7c1f30'], ['brown', 'Brown', '#5f3c1f']];
/** Income, then expenses. */
export const MONEY = [
  ['', 'Blue and Red', { light: ['#0a62b9', '#b91c1c'], dark: ['#62b6ff', '#ff8f8f'] }],
  ['green-red', 'Green and Red', { light: ['#0b6b3a', '#b91c1c'], dark: ['#5fd39a', '#ff8f8f'] }],
  ['blue-orange', 'Blue and Orange', { light: ['#0a62b9', '#bf3d0b'], dark: ['#62b6ff', '#ff9468'] }],
  ['red-blue', 'Red and Blue', { light: ['#b91c1c', '#0a62b9'], dark: ['#ff8f8f', '#62b6ff'] }],
  ['green-plain', 'Green and Plain', { light: ['#0b6b3a', '#15181b'], dark: ['#5fd39a', '#eef1f2'] }],
];
export const LOOKS = [['', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']];
const has = (list, id) => list.find(([k]) => k === id);

/** What to change from the normal colours. Settings that make no sense are ignored. */
export function lookOf({ theme, money, look } = {}) {
  const ready = theme && has(THEMES, theme)?.[2];
  const main = isHex(theme) ? ownPalette(theme) : ready ? palette(ready) : { light: {}, dark: {} }; const pair = money && has(MONEY, money)?.[2];
  const mode = (m) => ({ ...main[m], ...(pair && { in: pair[m][0], out: pair[m][1] }) });
  return { look: has(LOOKS, look)?.[0] || '', light: mode('light'), dark: mode('dark') };
}
/** The choice a saved setting stands for. Names that are no longer used mean the usual colour. */
export const themeId = (theme) => (isHex(theme) || has(THEMES, theme) ? theme : '');
export const themeName = (theme) => (isHex(theme) ? 'Your Own' : has(THEMES, themeId(theme))[1]);

/** Shows a look now, and keeps it worked out so early.js can use it before the app starts next time. */
export function setLook(meta) {
  const paint = { v: 3, ...lookOf(meta) };
  try { localStorage.setItem('mmt.paint', JSON.stringify(paint)); } catch { /* shown, but not remembered */ }
  window.paint(paint);
}
