// Works out amounts such as "12.50+3x2" exactly, using whole-number fractions. Returns cents, or null.
const norm = (s) => String(s).replace(/[\s,]/g, '').replace(/^S?\$/i, '').replace(/[×x]/gi, '*').replace(/÷/g, '/').replace(/−/g, '-');
export const isSum = (text) => /[+*/]|.-/.test(norm(text));

const OPS = '÷×−+';
/** Adds one key to what's typed. A second decimal point is ignored, and a new + − × ÷ takes the last one's place. */
export function pressKey(text, key) {
  if (key === '.') return /\.\d*$/.test(text) ? text : text + key;
  if (!OPS.includes(key)) return text + key;
  return text && (OPS.includes(text.at(-1)) ? text.slice(0, -1) : text) + key;
}
/** Leaves off a + − × ÷ that nothing follows yet, so a sum counts for what's typed so far. */
export const tidySum = (text) => text.trim().replace(/[÷×−+*/x-]$/i, '');

export function calcCents(text) {
  const tokens = norm(text).match(/\d+\.?\d*|\.\d+|[+\-*/]|./g) || [];
  if (!tokens.length || tokens.length > 60) return null;
  const nums = []; const ops = [];
  for (let i = 0; i < tokens.length; i++) {
    if (i % 2) { if (!'+-*/'.includes(tokens[i])) return null; ops.push(tokens[i]); continue; }
    const m = /^(\d{0,9})(?:\.(\d{0,4}))?$/.exec(tokens[i]);
    if (!m || !(m[1] || m[2])) return null;
    const dec = m[2] || '';
    nums.push([BigInt((m[1] || '0') + dec), 10n ** BigInt(dec.length)]);
  }
  if (nums.length !== ops.length + 1) return null;
  for (let i = 0; i < ops.length;) {
    if (ops[i] !== '*' && ops[i] !== '/') { i++; continue; }
    const [a, b] = nums[i]; const [c, d] = nums[i + 1];
    if (ops[i] === '/' && c === 0n) return null;
    nums.splice(i, 2, ops[i] === '*' ? [a * c, b * d] : [a * d, b * c]); ops.splice(i, 1);
  }
  let [n, d] = nums[0];
  ops.forEach((op, i) => { const [a, b] = nums[i + 1]; n = op === '+' ? n * b + a * d : n * b - a * d; d *= b; });
  const neg = n < 0n; if (neg) n = -n;
  const cents = (n * 200n + d) / (2n * d); // round half up
  if (cents > 99999999999n) return null;
  return neg ? -Number(cents) : Number(cents);
}
