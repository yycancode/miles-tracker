import { nameKey, tidyName, hash } from './csv.js';
import { guessType } from './categories.js';
import { friendsPart } from './split.js';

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

/** What each name becomes: your own choice, then the same name here, then "closed" for accounts or "new" for categories. */
export function matchAll(names, { accounts, book }, picked = {}) {
  const same = (list, key) => list.find((x) => nameKey(x.name) === key)?.id;
  const own = (map, key) => (map && Object.hasOwn(map, key) ? map[key] : undefined); // a name can be a word JavaScript uses, such as "constructor"
  const out = { accounts: {}, categories: {}, fresh: picked.fresh || {} };
  for (const { key } of names.accounts.values()) out.accounts[key] = own(picked.accounts, key) ?? same(accounts, key) ?? 'closed';
  for (const [id, g] of names.categories) out.categories[id] = own(picked.categories, id) ?? same(book.top(g.kind, true), id.slice(g.kind.length + 1)) ?? 'new';
  return out;
}

/**
 * Works out everything an import would save, without saving it. Entries become history, which leaves balances, bills and miles alone.
 * Ids come from the contents, so importing a file again, or on another device, never makes a second copy.
 */
export function buildImport(entries, names, choices, state, { now = Date.now(), includeDuplicates = false } = {}) {
  const accounts = new Map(); const categories = new Map(); const made = { accounts: [], categories: [] };
  for (const { key, name } of names.accounts.values()) {
    const pick = choices.accounts[key];
    if (pick !== 'closed' && pick !== 'new') { accounts.set(key, pick); continue; }
    const rec = { id: `ca:${hash(key)}`, name: name.slice(0, 60), kind: 'bank', openingCents: 0, updatedAt: now, ...(pick === 'new' ? choices.fresh[key] : { closed: true }) };
    accounts.set(key, rec.id); made.accounts.push(rec);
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
  const merge = (list, extra) => { const ok = extra.filter((r) => kept.has(r.id)); const fresh = new Set(ok.map((r) => r.id)); return [...list.filter((r) => !fresh.has(r.id)), ...ok]; };
  return { added, duplicates, already, problems, state: { ...state, accounts: merge(state.accounts, made.accounts), categories: merge(state.categories, made.categories), txns: [...state.txns, ...added] } };
}
