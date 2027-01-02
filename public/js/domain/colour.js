// Works out the button colours for a theme or for a colour someone picks. Uses OKLCH, where equal lightness looks equal in every hue.

/** The normal graphite colours. They match the start of styles.css, and a test checks that. Only buttons and amounts change with a theme. */
export const DEFAULTS = {
  light: { bg: '#ffffff', ink: '#15181b', muted: '#596067', tint: '#eef0f1', press: '#e0e4e6', line: '#e3e6e8', track: '#d5dadd', 'edge-line': '#7d868d', button: '#353a44', 'on-accent': '#ffffff', 'button-line': 'transparent', in: '#0a62b9', out: '#b91c1c', warn: '#b91c1c', toast: '#22272b' },
  dark: { bg: '#131517', ink: '#eef1f2', muted: '#a5adb3', tint: '#23272a', press: '#30363a', line: '#2a2f32', track: '#3a4146', 'edge-line': '#747e86', button: '#626a7a', in: '#62b6ff', out: '#ff8f8f', warn: '#ff8f8f', toast: '#3a4146',
    sheet: '#1a1d1f', 'sheet-tint': '#282d31', 'sheet-press': '#343b40', 'sheet-line': '#31373b' },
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
/** White, or black where white would be hard to read. */
const inkOn = (hex) => (contrast('#ffffff', hex) >= 4.5 ? '#ffffff' : '#000000');

/** A ready-made colour. On a dark page it's made lighter, just until it stands out. */
export function palette(pick) {
  const [L, C, H] = toLch(pick); let dark = pick.toLowerCase();
  for (let l = L; l < 1 && contrast(dark, DEFAULTS.dark.bg) < 3.3; l += 0.005) dark = toHex(l, C * 1.5, H);
  return { light: { button: pick.toLowerCase() }, dark: { button: dark } };
}

/** A person's own colour: exactly what they picked, in light and dark, with text on it that can be read. */
export function ownPalette(pick) {
  const own = pick.toLowerCase(); const [, C] = toLch(own);
  const mode = (c) => ({ button: own, 'on-accent': inkOn(own),
    // A white, grey or black button that's nearly the colour of the page needs an edge to be seen.
    'button-line': C < 0.05 && contrast(own, c.bg) < 1.25 ? c['edge-line'] : 'transparent' });
  return { light: mode(DEFAULTS.light), dark: mode(DEFAULTS.dark) };
}
