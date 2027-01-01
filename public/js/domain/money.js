/** Parses typed money into integer cents without floating point. Returns null if invalid. */
export function parseCents(text, { allowNegative = false } = {}) {
  const s = String(text).trim().replace(/^S?\$/i, '').replace(/,/g, '');
  const m = /^(-?)(\d{0,9})(?:\.(\d{0,2}))?$/.exec(s);
  if (!m || (!m[2] && !m[3]) || (m[1] && !allowNegative)) return null;
  const cents = Number(m[2] || 0) * 100 + Number((m[3] || '').padEnd(2, '0'));
  return m[1] && cents ? -cents : cents;
}
const nf = new Intl.NumberFormat('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (c) => `${c < 0 ? '−' : ''}S$${nf.format(Math.abs(c) / 100)}`;
/** The same without the S$, for lists where every figure is in Singapore dollars. */
export const plain = (c) => money(c).replace('S$', '');
export const centsInput = (c) => (c == null ? '' : (c / 100).toFixed(2));
export const count = (n) => new Intl.NumberFormat('en-SG').format(n).replace('-', '−');
