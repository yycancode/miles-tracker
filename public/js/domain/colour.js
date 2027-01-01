// Works out a full set of app colours from one colour, keeping text readable. Uses OKLCH, where equal lightness looks equal in every hue.

/** The normal navy colours. They match the start of styles.css, and a test checks that. */
export const DEFAULTS = {
  light: { head: '#1b2f66', 'head-ink': '#ffffff', 'on-accent': '#ffffff', 'head-dim': '#b9c5e3', accent: '#1e40af', button: '#1e40af', bg: '#f1f4f9', surface: '#ffffff', press: '#e7ecf5', tint: '#e6edfc', ink: '#0f172a', muted: '#526077', line: '#dce3ec', 'edge-line': '#76859c', tag: '#5b6a82', 'on-tag': '#ffffff', in: '#0a62b9', out: '#bf3d0b', warn: '#b91c1c', toast: '#1e293b', 'toast-link': '#a9c4ff' },
  dark: { head: '#17223f', 'head-dim': '#a9b6d3', accent: '#8ab8ff', button: '#2c5be0', bg: '#080d1a', surface: '#0f172a', press: '#1f2b44', tint: '#1b2c52', ink: '#f2f5fb', muted: '#a3b1c6', line: '#27344d', 'edge-line': '#6b7c98', tag: '#a3b1c6', 'on-tag': '#0f172a', in: '#62b6ff', out: '#ff9468', warn: '#ff8f8f', toast: '#1e293b', 'toast-link': '#a9c4ff',
    'd-bg': '#0f172a', 'd-surface': '#172136', 'd-line': '#2f3d59', 'd-press': '#263553' },
};
export const isHex = (x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);

const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const linear = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
const light = (hex) => { const [r, g, b] = linear(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** How well one colour reads on another, from 1 to 21. Normal text needs 4.5. */
export function contrast(a, b) { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

/** Lightness 0 to 1, strength, and hue in radians. */
function toLch(hex) {
  const [r, g, b] = linear(hex);
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}
/** Back to a hex colour. Screens can't show every strength, so it's reduced until it fits. */
function toHex(L, C, H) {
  for (let c = C; ; c -= 0.004) {
    const k = Math.max(0, c); const A = k * Math.cos(H); const B = k * Math.sin(H);
    const [l, m, s] = [L + 0.3963377774 * A + 0.2158037573 * B, L - 0.1055613458 * A - 0.0638541728 * B, L - 0.0894841775 * A - 1.291485548 * B].map((x) => x ** 3);
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (k === 0 || rgb.every((v) => v > -0.0005 && v < 1.0005)) return `#${rgb.map((v) => Math.round(255 * toGamma(Math.min(1, Math.max(0, v)))).toString(16).padStart(2, '0')).join('')}`;
  }
}
/** Moves a colour lighter or darker, a little at a time, until it reads well on all of `others`. */
function until(hex, others, min, step) {
  let [L, C, H] = toLch(hex); let out = hex;
  while (others.some((o) => contrast(out, o) < min) && (step > 0 ? L < 1 : L > 0)) { L = Math.min(1, Math.max(0, L + step)); out = toHex(L, C, H); }
  return out;
}

/** White, or black where white would be hard to read. */
const inkOn = (hex) => (contrast('#ffffff', hex) >= 4.5 ? '#ffffff' : '#000000');

/** Everything that changes with the main colour, for light and dark. */
export function palette(pick) {
  const [L, C, H] = toLch(pick);
  const strength = Math.min(1, C / 0.09); // a grey pick gives plain greys
  // Backgrounds and grey text only hint at the colour, because warm tints look much stronger than navy's.
  const VIVID = ['head', 'head-dim', 'accent', 'button', 'tint', 'toast-link'];
  const turned = (mode, names) => Object.fromEntries(names.map((n) => { const [l, c] = toLch(DEFAULTS[mode][n]); return [n, toHex(l, c * strength * (VIVID.includes(n) ? 1 : 0.55), H)]; }));

  const l = turned('light', ['bg', 'press', 'tint', 'muted', 'line', 'edge-line', 'tag', 'toast', 'toast-link', 'head-dim']);
  l.head = pick.toLowerCase();
  l['head-dim'] = until(l['head-dim'], [l.head], 4.5, 0.01);
  l.accent = until(toHex(Math.min(0.5, Math.max(0.42, L)), C * 1.3, H), ['#ffffff', l.bg, l.press, l.tint], 4.5, -0.01); l.button = l.accent;
  l.muted = until(l.muted, [l.bg, l.press, l.tint], 4.5, -0.01);
  l['edge-line'] = until(l['edge-line'], [l.bg], 3, -0.01); l.tag = until(l.tag, ['#ffffff'], 4.5, -0.01);

  const d = turned('dark', ['head', 'head-dim', 'accent', 'button', 'bg', 'surface', 'press', 'tint', 'muted', 'line', 'edge-line', 'tag', 'toast', 'toast-link', 'd-bg', 'd-surface', 'd-line', 'd-press']);
  const pages = [d.bg, d.surface, d.press, d.tint, d['d-bg'], d['d-surface'], d['d-press']];
  d.accent = until(d.accent, pages, 4.5, 0.01); d.muted = until(d.muted, pages, 4.5, 0.01);
  d.button = until(d.button, ['#ffffff'], 4.5, -0.01); d['edge-line'] = until(d['edge-line'], [d['d-surface']], 3, 0.01);
  return { light: l, dark: d };
}

/** A person's own colour: the header and buttons are exactly what they picked, in light and dark, and the text on them changes to suit. */
export function ownPalette(pick) {
  const own = pick.toLowerCase(); const p = palette(own); const ink = inkOn(own); const [L, C, H] = toLch(own);
  for (const [mode, step] of [['light', -0.01], ['dark', 0.01]]) {
    const c = { ...DEFAULTS[mode], ...p[mode] };
    const pages = ['bg', 'surface', 'press', 'tint', 'd-bg', 'd-surface', 'd-press'].map((n) => c[n]).filter(Boolean);
    Object.assign(p[mode], {
      head: own, button: own, 'head-ink': ink, 'on-accent': ink,
      'head-dim': until(toHex(ink === '#000000' ? Math.max(0, L - 0.4) : Math.min(1, L + 0.35), Math.min(C, 0.04), H), [own], 4.5, ink === '#000000' ? -0.01 : 0.01),
      // Small text on the page is the pick too, unless it would be hard to read there.
      accent: until(own, pages, 4.5, step),
      // A white, grey or black button that's nearly the colour of the page needs an edge to be seen.
      'button-line': C < 0.05 && pages.some((x) => contrast(own, x) < 1.25) ? c['edge-line'] : 'transparent',
    });
  }
  return p;
}
