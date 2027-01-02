import { isDate } from './domain/dates.js';
import { ACCOUNT_KINDS, CATEGORIES, CORRECTIONS, GROUPS, METHODS, RENAMED } from './presets.js';
import { seedCategories, tidySeeds } from './domain/categories.js';
import { EVERY } from './domain/repeats.js';

export const SCHEMA = 5;
const COLLECTIONS = ['accounts', 'cards', 'txns', 'statements', 'budgets', 'categories', 'favourites', 'repeats'];
const blank = () => ({ version: SCHEMA, ...Object.fromEntries(COLLECTIONS.map((c) => [c, []])) });
export const emptyState = blank;

const str = (v, max = 300) => typeof v === 'string' && v.length <= max;
const id = (v) => str(v, 120) && v.length > 0 && !/\p{Surrogate}/u.test(v); // broken characters can't go in a link
const shares = (v) => num(v) && Number.isInteger(v);
const flag = (v) => typeof v === 'boolean';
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
  excluded: arr(category), choose: opt(shares), bonusMonthly: opt((x) => typeof x === 'boolean'),
  caps: arr(shape({ id, slot: opt(shares), name: str, limitCents: (x) => cents(x) && x >= 0 })),
  bonuses: arr(shape({ id, slot: opt(shares), name: str, rate: num, capId: opt(id), methods: arr(method),
    categories: (x) => x === '*' || arr(category)(x), except: arr(category) })),
})(v);

/** Friends' shares of an expense or refund. Together they can't be more than the amount. */
const split = (t) => (x) => ['expense', 'refund'].includes(t.type) && shape({ mode: oneOf('equal', 'shares', 'exact'), mine: opt(shares),
  people: arr(shape({ id, cents: (n) => cents(n) && n >= 0, weight: opt(shares) })) })(x)
  && new Set(x.people.map((p) => p.id)).size === x.people.length && x.people.reduce((n, p) => n + p.cents, 0) <= t.amountCents;

const SPECS = {
  accounts: shape({ name: str, kind: oneOf('person', ...ACCOUNT_KINDS.map(([k]) => k)), openingCents: cents, chaseOn: opt(isDate), closed: opt(flag), uncounted: opt(flag), order: opt(Number.isFinite),
    last4: opt((v) => /^\d{0,4}$/.test(v)), bankId: opt(id) }),
  cards: (c) => (c.payOn !== 'custom' || day(c.payDay)) && shape({ name: str, presetId: id, last4: opt((v) => /^\d{0,4}$/.test(v)), statementDay: day,
    dueMode: oneOf('days', 'fixed'), dueValue: (v) => Number.isInteger(v) && v >= 1 && v <= 60,
    payOn: opt(oneOf('statement', 'due', 'custom')), payDay: (v) => opt(day)(v), payFromId: opt(id),
    openingOwedCents: cents, openingDate: isDate, openingMiles: (v) => Number.isSafeInteger(v), rules, uncounted: opt(flag), order: opt(Number.isFinite),
    picks: opt(arr(shape({ from: isDate, groups: arr(oneOf(...Object.keys(GROUPS))) }))) })(c),
  txns: (v) => shape({
    type: oneOf('expense', 'refund', 'income', 'transfer', 'adjustment'),
    amountCents: (x) => cents(x) && (v.type === 'adjustment' || x > 0),
    date: isDate, postDate: opt(isDate), accountId: id, bankId: opt(id), milesType: opt(category), toId: v.type === 'transfer' ? id : opt(id),
    statementId: opt(id), merchant: opt(str), note: opt((x) => str(x, 2000)), createdAt: Number.isFinite,
    category: ['expense', 'refund'].includes(v.type) ? id : opt(id), method: opt(method),
    foreign: opt((x) => typeof x === 'boolean'), milesMode: opt(oneOf('auto', 'bonus', 'base', 'none', 'exact')),
    milesExact: opt(num), history: opt((x) => typeof x === 'boolean'), split: opt(split(v)),
  })(v),
  statements: shape({ cardId: id, closeDate: isDate, statementDay: (v) => opt(day)(v), billedCents: opt(cents) }),
  budgets: shape({ category: (v) => id(v), limitCents: (v) => cents(v) && v >= 0 }),
};
const template = (v) => SPECS.txns({ ...v, date: '2000-01-01', createdAt: 0 });
Object.assign(SPECS, {
  categories: shape({ name: (v) => str(v, 60) && v.length > 0, kind: oneOf('expense', 'income'), parentId: opt(id), milesType: opt(category),
    order: Number.isFinite, icon: opt((v) => str(v, 40)), tone: opt((v) => str(v, 40)), hidden: opt((v) => typeof v === 'boolean') }),
  // A favourite may leave the amount out, to be typed each time.
  favourites: shape({ name: (v) => str(v, 100) && v.length > 0, template: (v) => v && typeof v === 'object' && template({ ...v, amountCents: v.amountCents ?? 1 }) }),
  // Its entries' ids add a prefix and date to this one.
  repeats: shape({ id: (v) => str(v, 100), every: oneOf(...EVERY.map(([k]) => k)), start: isDate, after: opt(isDate), from: opt(id), template: (v) => v && typeof v === 'object' && template(v) }),
});
const LABEL = { categories: 'category', favourites: 'favourite', repeats: 'repeating entry', accounts: 'account', cards: 'card', txns: 'transaction', statements: 'statement', budgets: 'budget' };

const rename = (card) => {
  const r = card?.rules; if (!Array.isArray(r?.caps) || !Array.isArray(r.bonuses)) return card;
  const fix = (x) => (typeof x?.name === 'string' && Object.hasOwn(RENAMED, x.name) ? { ...x, name: RENAMED[x.name] } : x);
  // Beauty used to count as health, so a list with one gets the other.
  const beauty = (b) => (Array.isArray(b?.categories) && b.categories.includes('health') && !b.categories.includes('beauty') ? { ...b, categories: [...b.categories, 'beauty'] } : b);
  return { ...card, rules: { ...r, caps: r.caps.map(fix), bonuses: r.bonuses.map(fix).map(beauty) } };
};

const correct = (card) => {
  const fix = Object.hasOwn(CORRECTIONS, card?.presetId || '') && CORRECTIONS[card.presetId];
  return fix && Array.isArray(card.rules?.bonuses) ? { ...card, rules: fix(card.rules) } : card;
};

/**
 * Brings older data up to the current version. Version 1 had fixed categories, and no favourites or repeats.
 * Version 2 had no friends or split bills, so nothing needs changing.
 * Version 3 started with a set of categories, had no debit cards, and named caps differently.
 * Version 4 had some card rules wrong: bus and MRT fares, and food delivery with HSBC Revolution.
 */
export function upgrade(data) {
  let d = data;
  if (d?.version === 1) d = { ...d, version: 2, categories: seedCategories(), favourites: [], repeats: [] };
  if (d?.version === 2) d = { ...d, version: 3 };
  if (d?.version === 3) d = { ...d, version: 4, ...(Array.isArray(d.categories) && { categories: tidySeeds(d) }), ...(Array.isArray(d.cards) && { cards: d.cards.map(rename) }) };
  if (d?.version === 4) d = { ...d, version: 5, ...(Array.isArray(d.cards) && { cards: d.cards.map(correct) }) };
  return d;
}

/** Returns a clean state or throws an Error with a readable message. */
export function validateState(raw) {
  const data = upgrade(raw);
  if (!data || typeof data !== 'object') throw new Error('This file has no tracker data in it.');
  if (!Number.isInteger(data.version) || data.version < 1) throw new Error('This file has no valid version number.');
  if (data.version > SCHEMA) throw new Error('This backup is from a newer version of the app. Reload the app to update it, then try again.');
  const out = blank();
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
  const state = blank();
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
