import { closeFor, nextClose, cycleStart, dueDate, payDate } from './cycles.js';
import { monthOf } from './dates.js';
import { postDate } from './miles.js';

export const alive = (list) => list.filter((r) => !r.deleted);

export function accountBalance(account, txns) {
  let n = account.openingCents;
  for (const t of txns) {
    if (t.accountId === account.id) {
      if (t.type === 'expense' || t.type === 'transfer') n -= t.amountCents;
      else n += t.amountCents; // income, refund, and signed adjustments
    }
    if (t.type === 'transfer' && t.toId === account.id) n += t.amountCents;
  }
  return n;
}

const charge = (t) => (t.type === 'refund' ? -t.amountCents : t.type === 'expense' ? t.amountCents : 0);
export const statementId = (cardId, close) => `stmt:${cardId}:${close}`;

/** Statements for a card, newest first. Payments not tied to a statement clear the oldest first. */
export function cardStatements(card, txns, records, today) {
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
    if (t.accountId === card.id && charge(t)) at(closeFor(postDate(t), card.statementDay)).estimatedCents += charge(t);
  }
  const byId = new Map();
  for (const r of records) {
    if (r.cardId !== card.id || r.billedCents == null) continue;
    // Re-derive the closing date so a changed statement day doesn't create a second statement.
    const s = at(closeFor(r.closeDate, card.statementDay));
    s.billedCents = r.billedCents;
    byId.set(r.id, s);
  }
  // Fill months with no activity so history has no gaps.
  let c = [...map.keys()].sort()[0];
  while (c < current) { at(c); c = nextClose(c, card.statementDay); }

  const list = [...map.values()].sort((a, b) => (a.closeDate < b.closeDate ? -1 : 1));
  for (const s of list) byId.set(s.id, s);
  let pool = 0;
  for (const t of txns) {
    if (t.type !== 'transfer' || t.toId !== card.id) continue;
    const s = t.statementId && (byId.get(t.statementId)
      || map.get(closeFor(t.statementId.slice(-10), card.statementDay)));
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

/** Total owed: recorded charges, corrected by any billed amounts entered, less payments. */
export function cardOwed(card, txns, statements) {
  let n = 0;
  for (const s of statements) n += s.amountCents;
  for (const t of txns) if (t.type === 'transfer' && t.toId === card.id) n -= t.amountCents;
  return n;
}

/** Net spending in a month by category. Transfers, bill payments, income and adjustments don't count. */
export function monthSpend(txns, month) {
  const byCategory = new Map();
  let total = 0;
  for (const t of txns) {
    if (monthOf(t.date) !== month || !charge(t)) continue;
    total += charge(t);
    byCategory.set(t.category, (byCategory.get(t.category) || 0) + charge(t));
  }
  return { total, byCategory };
}
