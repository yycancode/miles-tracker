import { createStore } from './store.js';
import { alive, accountBalance, cardStatements, cardOwed } from './domain/ledger.js';
import { computeMiles, capStatus, sumMiles } from './domain/miles.js';
import { today } from './domain/dates.js';

export const store = createStore(window.localStorage);
export const newId = () => crypto.randomUUID();

/** Everything the screens show, worked out from saved records. Cached until data or the day changes. */
let cache; let cacheKey;
export function model() {
  const day = today();
  if (cache && cacheKey.state === store.state && cacheKey.day === day) return cache;
  const s = store.state;
  const txns = alive(s.txns);
  const accounts = alive(s.accounts).map((a) => ({ ...a, balance: accountBalance(a, txns) }));
  const cards = alive(s.cards).map((c) => {
    const statements = cardStatements(c, txns, alive(s.statements), day);
    const earned = computeMiles(c, txns);
    return { ...c, statements, earned, owed: cardOwed(c, txns, statements), caps: capStatus(c, earned, day), miles: c.openingMiles + sumMiles(earned) };
  });
  const names = new Map([...s.accounts, ...s.cards].map((r) => [r.id, r.deleted ? 'Deleted account' : r.name]));
  cache = { today: day, txns, accounts, cards, budgets: alive(s.budgets), name: (id) => names.get(id) || 'Deleted account' };
  cacheKey = { state: s, day };
  return cache;
}
