import { isDate } from './domain/dates.js';
import { CATEGORIES, METHODS } from './presets.js';

export const SCHEMA = 1;
export const COLLECTIONS = ['accounts', 'cards', 'txns', 'statements', 'budgets'];
export const emptyState = () => ({ version: SCHEMA, accounts: [], cards: [], txns: [], statements: [], budgets: [] });

const str = (v, max = 300) => typeof v === 'string' && v.length <= max;
const id = (v) => str(v, 120) && v.length > 0;
const cents = (v) => Number.isSafeInteger(v) && Math.abs(v) <= 1e12;
const num = (v) => Number.isFinite(v) && v >= 0 && v <= 1e6;
const day = (v) => Number.isInteger(v) && v >= 1 && v <= 31;
const opt = (f) => (v) => v === undefined || v === null || f(v);
const oneOf = (...xs) => (v) => xs.includes(v);
const arr = (f) => (v) => Array.isArray(v) && v.length <= 100 && v.every(f);
const shape = (spec) => (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  && Object.entries(spec).every(([k, f]) => f(v[k]));
const category = oneOf(...CATEGORIES.map((c) => c.id));
const method = oneOf(...METHODS.map((m) => m.id));

const rules = (v) => shape({
  pointName: (x) => str(x, 40),
  base: shape({ local: num, foreign: num }),
  ratio: shape({ points: (x) => num(x) && x > 0, miles: (x) => num(x) && x > 0 }),
  blockCents: (x) => Number.isInteger(x) && x >= 1 && x <= 100000,
  pointRounding: oneOf('floor', 'nearest'), roundMonthly: (x) => typeof x === 'boolean',
  monthlyCategories: arr(category), capPeriod: oneOf('calendar', 'statement'), capDate: oneOf('post', 'txn'),
  excluded: arr(category),
  caps: arr(shape({ id, name: str, limitCents: (x) => cents(x) && x >= 0 })),
  bonuses: arr(shape({ id, name: str, rate: num, capId: opt(id), methods: arr(method),
    categories: (x) => x === '*' || arr(category)(x), except: arr(category) })),
})(v);

const SPECS = {
  accounts: shape({ name: str, kind: oneOf('bank', 'cash', 'ewallet'), openingCents: cents }),
  cards: (c) => (c.payOn !== 'custom' || day(c.payDay)) && shape({ name: str, presetId: id, last4: opt((v) => /^\d{0,4}$/.test(v)), statementDay: day,
    dueMode: oneOf('days', 'fixed'), dueValue: (v) => Number.isInteger(v) && v >= 1 && v <= 60,
    payOn: opt(oneOf('statement', 'due', 'custom')), payDay: (v) => opt(day)(v), payFromId: opt(id),
    openingOwedCents: cents, openingDate: isDate, openingMiles: (v) => Number.isSafeInteger(v), rules })(c),
  txns: (v) => shape({
    type: oneOf('expense', 'refund', 'income', 'transfer', 'adjustment'),
    amountCents: (x) => cents(x) && (v.type === 'adjustment' || x > 0),
    date: isDate, postDate: opt(isDate), accountId: id, toId: v.type === 'transfer' ? id : opt(id),
    statementId: opt(id), merchant: opt(str), note: opt((x) => str(x, 2000)), createdAt: Number.isFinite,
    category: ['expense', 'refund'].includes(v.type) ? category : opt(category), method: opt(method),
    foreign: opt((x) => typeof x === 'boolean'), milesMode: opt(oneOf('auto', 'bonus', 'base', 'none', 'exact')),
    milesExact: opt(num),
  })(v),
  statements: shape({ cardId: id, closeDate: isDate, billedCents: opt(cents) }),
  budgets: shape({ category: (v) => v === '_total' || category(v), limitCents: (v) => cents(v) && v >= 0 }),
};
const LABEL = { accounts: 'account', cards: 'card', txns: 'transaction', statements: 'statement', budgets: 'budget' };

/** Returns a clean state or throws an Error with a readable message. */
export function validateState(data) {
  if (!data || typeof data !== 'object') throw new Error('This file has no tracker data in it.');
  if (!Number.isInteger(data.version) || data.version < 1) throw new Error('This file has no valid version number.');
  if (data.version > SCHEMA) throw new Error('This backup is from a newer version of the app. Reload the app to update it, then try again.');
  const out = emptyState();
  for (const c of COLLECTIONS) {
    if (!Array.isArray(data[c])) throw new Error(`This backup is missing its ${LABEL[c]} list.`);
    const seen = new Set();
    data[c].forEach((r, i) => {
      const ok = r && typeof r === 'object' && id(r.id) && Number.isFinite(r.updatedAt) && !seen.has(r.id)
        && (r.deleted === true || SPECS[c](r));
      if (!ok) throw new Error(`This backup is damaged: ${LABEL[c]} ${i + 1} can’t be read.`);
      seen.add(r.id);
      out[c].push(r.deleted ? { id: r.id, updatedAt: r.updatedAt, deleted: true } : r);
    });
  }
  return out;
}

export function serialize(state, exportedAt = new Date().toISOString()) {
  return JSON.stringify({ app: 'miles-tracker', exportedAt, data: state }, null, 1);
}

export function parseBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { throw new Error('This isn’t a readable backup file.'); }
  if (file?.app !== 'miles-tracker') throw new Error('This file isn’t a backup from this app.');
  return { exportedAt: str(file.exportedAt) ? file.exportedAt : '', state: validateState(file.data) };
}

/** Newest edit wins. On a tie a deletion wins, then a stable text comparison, so merge order never matters. */
function wins(a, b) {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt;
  if (!!a.deleted !== !!b.deleted) return !!a.deleted;
  return JSON.stringify(a) > JSON.stringify(b);
}

export function mergeStates(mine, theirs) {
  const state = emptyState();
  const summary = { added: 0, updated: 0, deleted: 0 };
  for (const c of COLLECTIONS) {
    const map = new Map(mine[c].map((r) => [r.id, r]));
    for (const r of theirs[c]) {
      const old = map.get(r.id);
      if (old && !wins(r, old)) continue;
      if (!old || old.deleted) { if (!r.deleted) summary.added++; }
      else if (r.deleted) summary.deleted++;
      else summary.updated++;
      map.set(r.id, r);
    }
    state[c] = [...map.values()];
  }
  return { state, summary };
}
