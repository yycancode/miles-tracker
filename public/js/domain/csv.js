import { isDate, makeDate, daysInMonth } from './dates.js';
import { friendsPart } from './split.js';
import { wholeMiles } from './miles.js';

/** Splits text into rows of cells. Works for commas, semicolons and tabs, with quotes around cells that need them. */
export function parseTable(text) {
  const s = text.replace(/^\uFEFF/, '');
  const first = s.slice(0, s.search(/[\r\n]/) < 0 ? s.length : s.search(/[\r\n]/)).replace(/"[^"]*"/g, '');
  const sep = ['\t', ';', ','].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = []; let cell = ''; let quoted = false; let i = 0;
  const endCell = () => { row.push(cell.replace(/^'(?=[=+\-@\t\r'])/, '')); cell = ''; };
  const endRow = () => { endCell(); if (row.some((x) => x.trim())) rows.push(row); row = []; };
  for (; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) endCell();
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; endRow(); }
    else cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

/** Writes rows as CSV. Text that a spreadsheet would run as a formula gets an apostrophe in front. */
export function toCsv(rows) {
  const cell = (v) => { const s = typeof v === 'number' ? String(v) : String(v ?? '').replace(/^(?=[=+\-@\t\r'])/, "'"); return /[",;\r\n\t]|^\s|\s$/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

export const FIELDS = [['date', 'Date'], ['account', 'Account'], ['amount', 'Amount'], ['type', 'Income or expense'], ['category', 'Category'], ['sub', 'Subcategory'], ['note', 'Note or merchant'], ['description', 'Description'], ['currency', 'Currency'], ['share', 'Your Share']];
const HEADINGS = {
  date: /^(date|period|date ?& ?time|datetime)$/, account: /^(accounts?|from account|payment method)$/, type: /^(income ?\/ ?expenses?|type|transaction type)$/,
  category: /^(main ?)?category$/, sub: /^sub[ -]?categor(y|ies)$/, note: /^(note|merchant|payee|title)$/, description: /^(description|memo|remarks?|details?)$/, currency: /^currency$/, share: /^your share$/,
};
const clean = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const isSgd = (s) => /^(sgd|s\$|amount \(?(sgd|s\$)\)?)$/.test(clean(s));

/**
 * Finds which column holds what, by heading. -1 means not found.
 * Money Manager names one column after your main currency. That's the real total, while Amount can be in another currency.
 */
export function findColumns(table) {
  let best = null;
  table.slice(0, 15).forEach((cells, row) => {
    const at = (re) => cells.findIndex((x) => re.test(clean(x)));
    const c = { row, ...Object.fromEntries(Object.entries(HEADINGS).map(([k, re]) => [k, at(re)])) };
    const main = cells.findIndex(isSgd); const other = cells.findIndex((x) => /^[A-Z]{3}$/.test(String(x).trim()) && !isSgd(x));
    c.amount = main >= 0 ? main : other >= 0 ? other : at(/^(amount|value|total)$/);
    // The main currency column is already converted, so each row's own currency doesn't matter.
    if (main >= 0) c.currency = -1;
    c.unit = main < 0 && other >= 0 ? cells[other].trim() : null;
    const found = FIELDS.filter(([k]) => c[k] >= 0).length;
    if (!best || found > best.found) best = { ...c, found };
  });
  return best || { row: 0, found: 0, unit: null, ...Object.fromEntries(FIELDS.map(([k]) => [k, -1])) };
}

/** Changes which column holds something, after someone picks it from the list. */
export function withColumn(cols, table, key, index) {
  const c = { ...cols, [key]: index };
  if (key === 'amount') { const head = String(table[cols.row]?.[index] ?? '').trim(); c.unit = /^[A-Z]{3}$/.test(head) && !isSgd(head) ? head : null; if (isSgd(head)) c.currency = -1; }
  return c;
}

const SLASHED = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?=$|[ ,T])/;
/** Whether dates are day-first or month-first. Null means they could be either; "any" means it doesn't matter. */
export function dateOrder(table, cols) {
  let seen = false; let day = false; let month = false;
  for (const r of table.slice(cols.row + 1)) {
    const m = SLASHED.exec(String(r[cols.date] ?? '').trim()); if (!m) continue;
    seen = true; if (+m[1] > 12) day = true; if (+m[2] > 12) month = true;
  }
  return !seen ? 'any' : day && !month ? 'dmy' : month && !day ? 'mdy' : null;
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function readDate(text, order) {
  const s = String(text ?? '').trim(); let y; let m; let d; let x;
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s) + 1e-9) * 86400000).toISOString().slice(0, 10);
  if ((x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?=$|[ ,T])/.exec(s))) [, y, m, d] = x.map(Number);
  else if ((x = SLASHED.exec(s))) { [d, m] = order === 'mdy' ? [+x[2], +x[1]] : [+x[1], +x[2]]; y = +x[3]; }
  else if ((x = /^(\d{1,2})[ -]([a-z]{3})[a-z]*\.?[ ,-]+(\d{4}|\d{2})\b/i.exec(s))) { d = +x[1]; m = MONTHS.indexOf(x[2].toLowerCase()) + 1; y = +x[3]; }
  else if ((x = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})\b/i.exec(s))) { m = MONTHS.indexOf(x[1].toLowerCase()) + 1; d = +x[2]; y = +x[3]; }
  else return null;
  if (y < 100) y += 2000;
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m))) return null;
  const out = makeDate(y, m, d); return isDate(out) ? out : null;
}
/** Cents from a cell. Spreadsheets can store 12.3 as 12.300000000000001, so it rounds. */
function readCents(text) {
  let s = String(text ?? '').trim().replace(/−/g, '-').replace(/^(-?)\s*(S?\$|SGD)\s*/i, '$1').replace(/[, ]/g, '');
  if (/^\(.+\)$/.test(s)) s = `-${s.slice(1, -1)}`;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s)) return null;
  const n = Math.round(Number(Number(s).toFixed(6)) * 100);
  return Number.isSafeInteger(n) && Math.abs(n) <= 1e11 ? n : null;
}
function readType(text, cents) {
  const s = clean(text).replace(/[.\s-]/g, '');
  if (!s) return cents < 0 ? 'out' : 'in';
  if (/^(income|inc|in|credit)$/.test(s)) return 'income';
  if (/^(expenses?|exp|out|debit)$/.test(s)) return 'expense';
  if (s === 'refund') return 'refund';
  if (/^transfer(out)?$/.test(s)) return 'transfer';
  return s === 'transferin' ? 'received' : null;
}

/** A short fixed id for some text. Not for security: it only needs to differ between entries. */
export function hash(text) {
  let a = 0xdeadbeef; let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(36) + (a >>> 0).toString(36);
}

/** Turns rows into entries, and lists the rows it can't use with the reason. Row numbers match the spreadsheet's. */
export function readEntries(table, cols, order) {
  const entries = []; const problems = []; const seen = new Map();
  table.slice(cols.row + 1).forEach((r, i) => {
    const get = (k) => (cols[k] >= 0 ? String(r[cols[k]] ?? '').trim() : '');
    const bad = (why) => { problems.push({ row: cols.row + i + 2, why, text: [get('date'), get('note') || get('category'), get('amount')].filter(Boolean).join(', ') }); };
    if (cols.unit) return bad(`Amounts are in ${cols.unit}, not Singapore dollars`);
    const date = readDate(get('date'), order); if (!date) return bad('The date can’t be read');
    let cents = readCents(get('amount')); if (cents == null) return bad('The amount can’t be read');
    if (get('currency') && !isSgd(get('currency'))) return bad(`The amount is in ${get('currency')}, not Singapore dollars`);
    let type = readType(get('type'), cents);
    if (!type) return bad(`“${get('type')}” isn’t income, an expense or a transfer`);
    const share = get('share') && ['expense', 'refund'].includes(type) ? readCents(get('share')) : null;
    if (share != null) cents = share;
    if (!cents) return bad('The amount is zero');
    if (type === 'out' || type === 'in') { type = type === 'out' ? 'expense' : 'income'; cents = Math.abs(cents); }
    if (cents < 0 && type === 'expense') { type = 'refund'; cents = -cents; }
    if (cents < 0) return bad('The amount is below zero');
    let account = get('account'); if (!account) return bad('There’s no account');
    const entry = { type, date, cents, account, to: null, category: get('category'), sub: get('sub'), merchant: get('note').slice(0, 100), note: get('description').slice(0, 2000), row: cols.row + i + 2 };
    if (type === 'transfer' || type === 'received') {
      if (!entry.category) return bad('There’s no account for the other side of the transfer');
      entry.to = entry.category; entry.category = ''; entry.sub = '';
      if (type === 'received') [entry.account, entry.to] = [entry.to, entry.account];
      entry.received = type === 'received'; entry.type = 'transfer';
    }
    entries.push(entry); return null;
  });
  // A transfer can be written twice, once from each side. Keep one.
  const key = (e) => JSON.stringify([e.type, e.date, e.cents, e.account, e.to, e.category, e.sub, ...(e.type === 'transfer' ? [] : [e.merchant, e.note])]);
  const sent = new Map(); for (const e of entries) if (e.type === 'transfer' && !e.received) sent.set(key(e), (sent.get(key(e)) || 0) + 1);
  const kept = entries.filter((e) => { const n = e.received ? sent.get(key(e)) || 0 : 0; if (n) sent.set(key(e), n - 1); return !n; });
  return { problems, entries: kept.map(({ received, ...e }) => { const k = key(e); const n = (seen.get(k) || 0) + 1; seen.set(k, n); return { ...e, id: `csv:${hash(`${k}#${n}`)}` }; }) };
}

/** A name without case, punctuation or emoji, for comparing. Names made only of emoji are kept whole. */
export const nameKey = (s) => plain(s) || String(s).trim();
const plain = (s) => clean(s).normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Compares names without case, punctuation or emoji. */
export const sameName = (a, b) => plain(a) !== '' && plain(a) === plain(b);
/** A name without emoji, as the app draws its own icons. */
export const tidyName = (s) => s.replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u{1f3fb}-\u{1f3ff}]/gu, '').replace(/\s+/g, ' ').trim() || s.trim();

const TYPE = { income: 'Income', expense: 'Exp.', refund: 'Refund', transfer: 'Transfer-Out', adjustment: 'Adjustment' };
/** Rows for a spreadsheet, newest first, using Money Manager's column names. */
export function entryRows(txns, m, methodName = () => '') {
  const dollars = (c) => Number((c / 100).toFixed(2));
  return [['Date', 'Account', 'Category', 'Subcategory', 'Note', 'Amount', 'Income/Expense', 'Description', 'How Paid', 'Your Share', 'Estimated Miles'],
    ...[...txns].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt)).map((t) => {
      const spend = t.type === 'expense' || t.type === 'refund'; const main = t.category && m.book.root(t.category);
      const miles = m.cards.find((c) => c.id === t.accountId)?.earned.byTxn.get(t.id)?.miles;
      return [t.date, m.name(t.accountId), t.type === 'transfer' ? m.name(t.toId) : t.category ? m.book.name(main) : t.type === 'income' ? 'Other Income' : '', main && main !== t.category ? m.book.name(t.category) : '', t.merchant || '',
        dollars(t.amountCents), TYPE[t.type], t.note || '', t.method ? methodName(t.method) : '', spend ? dollars(t.amountCents - friendsPart(t)) : '', miles ? wholeMiles(miles) : ''];
    })];
}
