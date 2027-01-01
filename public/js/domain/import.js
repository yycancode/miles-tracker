import { nameKey, tidyName, hash } from './csv.js';
import { guessType } from './categories.js';
import { friendsPart } from './split.js';
import { PRESETS, presetRules } from '../presets.js';
import { quarterStart } from './dates.js';

const kindOf = (e) => (e.type === 'income' ? 'income' : 'expense');

/** The different accounts and main categories in a file, with how often each is used. Names that differ only by emoji, case or spacing count as one. */
export function groupNames(entries) {
  const accounts = new Map(); const categories = new Map();
  const add = (map, key, name, extra) => { const g = map.get(key) || { key, name: tidyName(name), count: 0, ...extra }; g.count++; map.set(key, g); return g; };
  for (const e of entries) {
    add(accounts, nameKey(e.account), e.account);
    if (e.type === 'transfer') { add(accounts, nameKey(e.to), e.to); continue; }
    if (!e.category) continue;
    const g = add(categories, `${kindOf(e)}|${nameKey(e.category)}`, e.category, { kind: kindOf(e), subs: new Map() });
    if (e.sub && nameKey(e.sub) !== nameKey(e.category)) g.subs.set(nameKey(e.sub), tidyName(e.sub));
  }
  return { accounts, categories };
}

const KINDS = [['debit', /debit/], ['loan', /\bloans?\b|mortgage/], ['cpf', /\bcpf\b|medisave/], ['investment', /invest|stocks?\b|shares|broker|endowus|syfe|stashaway|tiger|moomoo|crypto|\bsrs\b/],
  ['ewallet', /paylah|paynow|grabpay|youtrip|revolut|shopeepay|e-?wallet|ez-?link|\bwise\b|google pay|apple pay|alipay|wechat/], ['cash', /^cash\b|^wallet$|^purse$/],
  ['card', /credit|visa|master ?card|amex|american express|\bcards?\b|\bppv\b/]];
/** The kind of account a name suggests, where "card" is a credit card. Only a starting point, which can be changed. */
export function guessKind(name) {
  const n = name.toLowerCase(); const found = KINDS.find(([, re]) => re.test(n))?.[0];
  return found || (guessPreset(name) !== 'custom' ? 'card' : /saving/.test(n) ? 'savings' : 'bank');
}
const CARDS = [['uob-ladys-solitaire', /solitaire/], ['uob-ladys', /lady.?s/], ['uob-pv', /preferred|\bppv\b/], ['citi-pm', /premier ?miles/], ['uob-prvi', /\bprvi\b/], ['citi-rewards', /citi.*rewards?/], ['dbs-wwmc', /wom[ae]n.?s/], ['hsbc-revo', /revo(lution)?\b/], ['dbs-altitude', /altitude/]];
/** The built-in card a name suggests, or "custom". */
export const guessPreset = (name) => CARDS.find(([id, re]) => re.test(name.toLowerCase()) && PRESETS.some((p) => p.id === id))?.[0] || 'custom';
const idFor = (key) => `ca:${hash(key)}`;

/** What each name becomes: your own choice, then the same name here or one an earlier import made, and otherwise new. */
export function matchAll(names, { accounts, book }, picked = {}) {
  const same = (list, key) => list.find((x) => nameKey(x.name) === key)?.id;
  const own = (map, key) => (map && Object.hasOwn(map, key) ? map[key] : undefined); // a name can be a word JavaScript uses, such as "constructor"
  const out = { accounts: {}, categories: {}, fresh: {} };
  for (const { key } of names.accounts.values()) out.accounts[key] = own(picked.accounts, key) ?? same(accounts, key) ?? accounts.find((a) => a.id === idFor(key))?.id ?? 'new';
  const isNew = [...names.accounts.values()].filter(({ key }) => out.accounts[key] === 'new');
  for (const { key, name } of isNew) out.fresh[key] = { kind: guessKind(name), ...own(picked.fresh, key) };
  // A debit card's bank account: one that shares the first word of its name, or the only one there is.
  const banks = [...accounts.filter((a) => ['bank', 'savings'].includes(a.kind) && !a.closed).map((a) => [a.id, a.name]), ...isNew.filter(({ key }) => ['bank', 'savings'].includes(out.fresh[key].kind)).map(({ key, name }) => [idFor(key), name])];
  const first = (name) => nameKey(name).split(' ')[0];
  for (const { key, name } of isNew) { const f = out.fresh[key]; if (f.kind === 'debit' && f.bankId === undefined) { const fits = banks.filter(([, b]) => first(b) === first(name)); f.bankId = (fits.length === 1 ? fits : banks.length === 1 ? banks : [])[0]?.[0] || null; } }
  out.banks = banks;
  for (const [id, g] of names.categories) out.categories[id] = own(picked.categories, id) ?? same(book.top(g.kind, true), id.slice(g.kind.length + 1)) ?? 'new';
  return out;
}

/**
 * Works out everything an import would save, without saving it. Entries become history, which leaves balances, bills and miles alone.
 * Ids come from the contents, so importing a file again, or on another device, never makes a second copy.
 */
export function buildImport(entries, names, choices, state, { now = Date.now(), today = null, includeDuplicates = false } = {}) {
  const accounts = new Map(); const categories = new Map(); const made = { accounts: [], cards: [], categories: [] };
  for (const { key, name } of names.accounts.values()) {
    const pick = choices.accounts[key];
    if (pick !== 'closed' && pick !== 'new') { accounts.set(key, pick); continue; }
    const base = { id: idFor(key), name: name.slice(0, 60) }; const f = pick === 'new' ? choices.fresh[key] : {};
    accounts.set(key, base.id);
    if (f.kind === 'card') made.cards.push({ ...base, presetId: f.presetId || guessPreset(name), last4: '', statementDay: f.statementDay || 1, dueMode: 'days', dueValue: f.dueValue || 25, payOn: 'due', payDay: null, payFromId: null, openingOwedCents: f.openingOwedCents || 0, openingDate: today, openingMiles: 0, ...(f.groups?.some(Boolean) && { picks: [{ from: quarterStart(today), groups: f.groups.filter(Boolean) }] }), rules: presetRules(f.presetId || guessPreset(name)), updatedAt: now });
    else made.accounts.push({ ...base, kind: f.kind || 'bank', openingCents: (f.kind !== 'debit' && f.openingCents) || 0, ...(f.kind === 'debit' && { bankId: f.bankId || null, last4: '' }), ...(pick === 'closed' && { closed: true }), updatedAt: now });
  }
  const live = state.categories.filter((c) => !c.deleted); let order = Math.max(0, ...live.map((c) => c.order));
  for (const [id, g] of names.categories) {
    let main = choices.categories[id];
    if (main === 'new') {
      main = `cc:${hash(id)}`;
      made.categories.push({ id: main, name: g.name.slice(0, 60), kind: g.kind, parentId: null, order: ++order, ...(g.kind === 'expense' ? { milesType: guessType(g.name) } : {}), updatedAt: now });
    }
    categories.set(id, main);
    // Only main categories can have subcategories.
    const nested = live.find((c) => c.id === main)?.parentId;
    for (const [key, name] of g.subs) {
      let sub = nested ? main : live.find((c) => c.parentId === main && nameKey(c.name) === key)?.id;
      if (!sub) {
        sub = `cc:${hash(`${main}|${key}`)}`; const type = guessType(name);
        if (!made.categories.some((c) => c.id === sub)) made.categories.push({ id: sub, name: name.slice(0, 60), kind: g.kind, parentId: main, order: ++order, ...(g.kind === 'expense' ? { milesType: type === 'other' ? null : type } : {}), updatedAt: now });
      }
      categories.set(`${id}|${key}`, sub);
    }
  }

  const have = new Set(state.txns.map((t) => t.id));
  // Entries here by what they look like. One with a split can match on the full amount or on your share.
  const looks = (t, cents) => JSON.stringify([t.type, t.date, cents, t.accountId, t.toId || null]);
  const typed = new Map(); const used = new Set();
  for (const t of state.txns) if (!t.deleted) for (const cents of new Set([t.amountCents, t.amountCents - friendsPart(t)])) { const k = looks(t, cents); if (!typed.has(k)) typed.set(k, []); typed.get(k).push(t); }
  const ids = new Set(entries.map((e) => e.id));
  const added = []; const duplicates = []; const problems = []; let already = 0;
  // Files usually start with the newest entry. Keep that order within each day.
  const newestFirst = entries.length > 1 && entries[0].date >= entries.at(-1).date;
  entries.forEach((e, n) => {
    if (have.has(e.id)) { already++; return; }
    const t = { id: e.id, type: e.type, amountCents: e.cents, date: e.date, accountId: accounts.get(nameKey(e.account)), history: true, createdAt: newestFirst ? entries.length - n : n + 1, updatedAt: 1 };
    if (e.type === 'transfer') {
      t.toId = accounts.get(nameKey(e.to));
      if (t.toId === t.accountId) { problems.push({ row: e.row, why: 'Both sides of the transfer are the same account', text: `${e.date}, ${e.account} to ${e.to}` }); return; }
    } else {
      const key = `${kindOf(e)}|${nameKey(e.category)}`;
      t.category = e.category ? categories.get(`${key}|${nameKey(e.sub)}`) || categories.get(key) : kindOf(e) === 'income' ? 'income-other' : 'other';
    }
    if (e.merchant) t.merchant = e.merchant;
    if (e.note) t.note = e.note;
    // Entries from an earlier import of this same file have their own match already.
    const twin = typed.get(looks(t, e.cents))?.find((x) => !used.has(x.id) && !ids.has(x.id));
    if (twin) { used.add(twin.id); duplicates.push(t); if (!includeDuplicates) return; }
    added.push(t);
  });

  // Leave out accounts and categories that nothing uses, such as when every entry is already here.
  const kept = new Set(added.flatMap((t) => [t.accountId, t.toId, t.category]));
  for (const c of made.categories) if (kept.has(c.id) && c.parentId) kept.add(c.parentId);
  for (const a of made.accounts) if (kept.has(a.id) && a.bankId) kept.add(a.bankId);
  const merge = (list, extra) => { const ok = extra.filter((r) => kept.has(r.id)); const fresh = new Set(ok.map((r) => r.id)); return [...list.filter((r) => !fresh.has(r.id)), ...ok]; };
  return { added, duplicates, already, problems, state: { ...state, accounts: merge(state.accounts, made.accounts), cards: merge(state.cards, made.cards), categories: merge(state.categories, made.categories), txns: [...state.txns, ...added] } };
}
