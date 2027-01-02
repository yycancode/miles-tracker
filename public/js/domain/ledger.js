import { closeFor, nextClose, cycleStart, dueDate, payDate } from './cycles.js';
import { addDays, daysInMonth, diffDays, makeDate, monthOf } from './dates.js';
import { postDate } from './miles.js';
import { friendsPart } from './split.js';

export const alive = (list) => list.filter((r) => !r.deleted);

/**
 * How one entry changes an account's or card's balance. Imported history doesn't: today's balances already include it.
 * A debit card purchase comes out of the bank account saved on it, and not out of the card as well.
 */
export const effect = (id, t) => (t.history || (t.bankId && t.accountId === id) ? 0 : moved(id, t));
/** What an entry did on one page, including history and a debit card's own purchases. */
export function moved(id, t) {
  let n = 0;
  if (t.accountId === id || (t.bankId && t.bankId === id)) n += t.type === 'expense' || t.type === 'transfer' ? -t.amountCents : t.amountCents; // adjustments are signed
  if (t.type === 'transfer' && t.toId === id) n += t.amountCents;
  return n;
}
/** What you have and what you owe, leaving out anything turned off with `uncounted`. */
export function worth({ accounts, cards, people }) {
  const sum = (list, f) => list.filter((x) => !x.uncounted).reduce((n, x) => n + f(x), 0);
  const loans = accounts.filter((a) => a.kind === 'loan'); const own = accounts.filter((a) => a.kind !== 'loan');
  return {
    assets: sum(own, (a) => a.balance) + sum(people, (p) => Math.max(0, p.balance)),
    debts: sum(loans, (a) => -a.balance) + sum(cards, (c) => c.owed) + sum(people, (p) => Math.max(0, -p.balance))
  };
}
export const accountBalance = (account, txns) => txns.reduce((n, t) => n + effect(account.id, t), account.openingCents);

/** What an entry adds to a card's bill: always the full amount. */
const billed = (t) => (t.type === 'refund' ? -t.amountCents : t.type === 'expense' ? t.amountCents : 0);
/** What an entry adds to your own spending: the full amount less friends' shares. */
export const charge = (t) => billed(t) - Math.sign(billed(t)) * friendsPart(t);
export const statementId = (cardId, close) => `stmt:${cardId}:${close}`;

/** Statements for a card, newest first. Payments not tied to a statement clear the oldest first. */
export function cardStatements(card, all, records, today) {
  const txns = all.filter((t) => !t.history);
  const map = new Map();
  const at = (close) => {
    if (!map.has(close)) {
      const due = dueDate(close, card);
      map.set(close, {
        id: statementId(card.id, close), closeDate: close, startDate: cycleStart(close, card.statementDay),
        dueDate: due, payDate: payDate(close, due, card), estimatedCents: 0, billedCents: null, paidCents: 0,
      });
    }
    return map.get(close);
  };
  const current = closeFor(today, card.statementDay);
  at(current);
  if (card.openingOwedCents) at(closeFor(card.openingDate, card.statementDay)).estimatedCents += card.openingOwedCents;
  for (const t of txns) {
    if (t.accountId === card.id && billed(t)) at(closeFor(postDate(t), card.statementDay)).estimatedCents += billed(t);
  }
  for (const r of records) {
    if (r.cardId !== card.id || r.billedCents == null) continue;
    const close = closeFor(r.closeDate, card.statementDay);
    if (r.statementDay ? r.statementDay === card.statementDay : close === r.closeDate) { at(close).billedCents = r.billedCents; continue; }
    // The statement day has changed since, so statements now cover other dates. Keep only the bank's correction.
    // Older records don't say which day it was, so a month-end date is read as day 31.
    const oldDay = r.statementDay ? r.statementDay : monthOf(addDays(r.closeDate, 1)) === monthOf(r.closeDate) ? Number(r.closeDate.slice(8)) : 31;
    const start = cycleStart(r.closeDate, oldDay);
    const inside = (date) => date >= start && date <= r.closeDate;
    let estimate = card.openingOwedCents && inside(card.openingDate) ? card.openingOwedCents : 0;
    for (const t of txns) if (t.accountId === card.id && inside(postDate(t))) estimate += billed(t);
    at(close).estimatedCents += r.billedCents - estimate;
  }
  // Fill months with no activity so history has no gaps.
  let c = [...map.keys()].sort()[0];
  while (c < current) { at(c); c = nextClose(c, card.statementDay); }

  const list = [...map.values()].sort((a, b) => (a.closeDate < b.closeDate ? -1 : 1));
  const byId = new Map(list.map((s) => [s.id, s]));
  let pool = 0;
  for (const t of txns) {
    if (t.type !== 'transfer' || t.toId !== card.id) continue;
    // A payment for a statement that no longer exists clears the oldest first, like any other.
    const s = t.statementId && byId.get(t.statementId);
    if (s) s.paidCents += t.amountCents; else pool += t.amountCents;
  }
  for (const s of list) {
    s.amountCents = s.billedCents ?? s.estimatedCents;
    s.open = s.closeDate > today; // billed from the statement date itself
    const due = Math.max(0, s.amountCents);
    if (s.paidCents > due) { pool += s.paidCents - due; s.paidCents = due; }
    if (!s.open && s.amountCents < 0) pool -= s.amountCents;
  }
  for (const s of list) {
    const use = Math.min(pool, Math.max(0, s.amountCents) - s.paidCents);
    if (use > 0) { s.paidCents += use; pool -= use; }
    s.remainingCents = Math.max(0, s.amountCents) - s.paidCents;
    s.status = s.open ? 'open' : s.remainingCents === 0 ? 'paid' : s.dueDate < today ? 'overdue' : s.payDate <= today ? 'ready' : 'upcoming';
  }
  return list.reverse();
}

/** Unpaid bills across cards: ready to pay now, and coming up (including statements still in progress). */
export function billsToPay(cards) {
  const all = cards.flatMap((card) => card.statements.filter((s) => s.remainingCents > 0).map((statement) => ({ card, statement })))
    .sort((a, b) => (a.statement.dueDate < b.statement.dueDate ? -1 : a.statement.dueDate > b.statement.dueDate ? 1 : 0));
  const isReady = ({ statement: s }) => s.status === 'ready' || s.status === 'overdue';
  return { ready: all.filter(isReady), upcoming: all.filter((b) => !isReady(b)) };
}

/** What an account already owed before its recorded entries, for turning it into a card that owes the same in total. */
export function owedBefore(account, txns) {
  let n = -account.balance;
  for (const t of txns) { if (t.history) continue; if (t.accountId === account.id) n -= billed(t); if (t.type === 'transfer' && t.toId === account.id) n += t.amountCents; }
  return n || 0;
}

/** Total owed: recorded charges, corrected by any billed amounts entered, less payments. */
export function cardOwed(card, txns, statements) {
  let n = 0;
  for (const s of statements) n += s.amountCents;
  for (const t of txns) if (t.type === 'transfer' && t.toId === card.id && !t.history) n -= t.amountCents;
  return n;
}

/** Money in and out of your pocket for a set of entries. Transfers and adjustments are neither. */
export function flow(txns) {
  let income = 0; let spent = 0;
  for (const t of txns) { if (t.type === 'income') income += t.amountCents; else spent += charge(t); }
  return { income, spent, net: income - spent };
}

/** Net spending (or income) by category id over any set of entries. */
export function byCategory(txns, kind = 'expense', key = (id) => id) {
  const out = new Map();
  for (const t of txns) {
    const n = kind === 'income' ? (t.type === 'income' ? t.amountCents : 0) : charge(t);
    if (!n) continue;
    const k = key(t.category || (kind === 'income' ? 'income-other' : 'other'));
    out.set(k, (out.get(k) || 0) + n);
  }
  return out;
}

/** The same by the card or account used. */
export const byAccount = (txns, kind) => byCategory(txns.map((t) => ({ ...t, category: t.accountId })), kind);

/** Each merchant's latest entry, best match first, for suggestions while typing. */
export function suggestMerchants(txns, text, type, limit = 4) {
  const q = text.trim().toLowerCase();
  const seen = new Map();
  for (const t of txns) {
    if (t.type !== type || !t.merchant || !t.merchant.toLowerCase().includes(q)) continue;
    const k = t.merchant.toLowerCase(); const old = seen.get(k);
    if (!old || t.date > old.date || (t.date === old.date && t.createdAt > old.createdAt)) seen.set(k, { ...t, uses: (old?.uses || 0) + 1 });
    else old.uses++;
  }
  return [...seen.values()].sort((a, b) => b.merchant.toLowerCase().startsWith(q) - a.merchant.toLowerCase().startsWith(q) || b.uses - a.uses).slice(0, limit);
}

/**
 * How a month's budget is going: what an even pace would have spent by the end of today, and what's left for each day.
 * Today counts as a day that's left. A past month has nothing to work out, and a later one has no average yet.
 */
export function budgetPace(limitCents, spentCents, month, today) {
  const now = monthOf(today); if (month < now) return null;
  const [y, m] = month.split('-').map(Number); const all = daysInMonth(y, m);
  const from = month === now ? today : `${month}-01`; const to = makeDate(y, m, all);
  const days = diffDays(from, to) + 1; const share = month === now ? Number(today.slice(8)) / all : null;
  return { from, to, days, perDayCents: Math.floor(Math.max(0, limitCents - spentCents) / days), averageCents: share && Math.round(limitCents * share), share };
}

/** Net spending in a month by category. Transfers, bill payments, income and adjustments don't count. */
export function monthSpend(txns, month, key) {
  const list = txns.filter((t) => monthOf(t.date) === month);
  return { total: flow(list).spent, byCategory: byCategory(list, 'expense', key) };
}
