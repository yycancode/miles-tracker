import { createStore } from './store.js';
import { alive, accountBalance, cardStatements, cardOwed } from './domain/ledger.js';
import { computeMiles, capStatus, sumMiles } from './domain/miles.js';
import { categoryBook } from './domain/categories.js';
import { dueEntries } from './domain/repeats.js';
import { personEffect } from './domain/split.js';
import { byOrder } from './domain/order.js';
import { today } from './domain/dates.js';

export const store = createStore(window.localStorage);
export const newId = () => crypto.randomUUID();

/** Everything the screens show, worked out from saved records. Cached until data or the day changes. */
let cache; let cacheKey;
export function model() {
  const day = today();
  if (cache && cacheKey.state === store.state && cacheKey.day === day) return cache;
  const s = store.state;
  const book = categoryBook(s.categories);
  const txns = alive(s.txns).map((t) => (t.category ? { ...t, milesType: book.get(t.category) ? book.milesType(t.category) : t.milesType || 'other' } : t));
  const people = byOrder(alive(s.accounts).filter((a) => a.kind === 'person').map((p) => ({ ...p, balance: txns.reduce((n, t) => n + personEffect(p.id, t), p.openingCents) }))
    .sort((a, b) => a.name.localeCompare(b.name)));
  // Closed accounts only give old entries a name, so they stay out of totals and lists.
  const closed = alive(s.accounts).filter((a) => a.closed).map((a) => ({ ...a, balance: accountBalance(a, txns) }));
  const open = byOrder(alive(s.accounts)).filter((a) => a.kind !== 'person' && !a.closed).map((a) => ({ ...a, balance: accountBalance(a, txns) }));
  const accounts = open.filter((a) => a.kind !== 'debit');
  // A debit card spends from its bank account, so it isn't money of its own. Without a live bank account it can't be used yet.
  const debits = open.filter((a) => a.kind === 'debit').map((a) => ({ ...a, bankId: accounts.some((b) => b.id === a.bankId) ? a.bankId : null }));
  const cards = byOrder(alive(s.cards)).map((c) => {
    const statements = cardStatements(c, txns, alive(s.statements), day);
    const earned = computeMiles(c, txns);
    return { ...c, statements, earned, owed: cardOwed(c, txns, statements), caps: capStatus(c, earned, day), miles: c.openingMiles + sumMiles(earned) };
  });
  const names = new Map([...s.accounts, ...s.cards].map((r) => [r.id, r.deleted ? 'Deleted account' : r.name]));
  cache = { today: day, book, favourites: alive(s.favourites), repeats: alive(s.repeats), txns, accounts, debits, closed, people, cards, budgets: alive(s.budgets), name: (id) => names.get(id) || 'Deleted account' };
  cacheKey = { state: s, day };
  return cache;
}

/** Adds repeating entries that have come due. Safe to call often. */
export function addDueEntries() {
  const s = store.state;
  const live = new Set([...alive(s.accounts), ...alive(s.cards)].map((r) => r.id));
  const usable = (t) => live.has(t.accountId) && (!t.bankId || live.has(t.bankId)) && (t.split?.people || []).every((p) => live.has(p.id)) && (t.type !== 'transfer' || live.has(t.toId));
  const due = dueEntries(alive(s.repeats), new Set(s.txns.map((t) => t.id)), usable, today());
  store.addGenerated(due);
  return due.length;
}
