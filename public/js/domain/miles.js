import { closeFor } from './cycles.js';
import { monthOf } from './dates.js';
import { GROUPS } from '../presets.js';

/*
 * Estimates points per transaction. Rates are in the bank's own points per S$1:
 * every eligible dollar earns the base rate, and bonus dollars earn (bonus - base) on top,
 * up to the cap. Base and bonus points are rounded separately, as the banks do.
 */
const EPS = 1e-7;
const floorPts = (n) => Math.sign(n) * Math.floor(Math.abs(n) + EPS);
const nearestPts = (n) => Math.sign(n) * Math.floor(Math.abs(n) + 0.5 + EPS);
const floorTo = (c, block) => Math.sign(c) * Math.floor(Math.abs(c) / block) * block;

/** Card rules use built-in spending types. `milesType` is filled in for your own categories. */
const typeOf = (t) => t.milesType || t.category;
export const postDate = (t) => t.postDate || t.date;
export const toMiles = (points, rules) => points * rules.ratio.miles / rules.ratio.points;
export const wholeMiles = (n) => Math.sign(n) * Math.floor(Math.abs(n) + EPS);
export const mpd = (pointsPerDollar, rules) => Math.round(toMiles(pointsPerDollar, rules) * 100) / 100;

export function periodKey(card, date) {
  return card.rules.capPeriod === 'statement' ? closeFor(date, card.statementDay) : monthOf(date);
}

/** The bonus categories chosen for a date. Before the first choice, that first one is assumed. */
export const picksAt = (picks, date) => ((picks || []).filter((p) => p.from <= date).at(-1) || picks?.[0])?.groups || [];
/** Adds a choice from a date on, in place of any that would have started then or later. */
export const changePicks = (picks, groups, from) => [...(picks || []).filter((p) => p.from < from), { from, groups }];

export function findBonus(rules, t, picks) {
  const mode = t.milesMode || 'auto';
  if (mode === 'base') return null;
  const byMethod = (b) => b.methods.includes(t.method);
  if (mode === 'bonus') return rules.bonuses.find(byMethod) || rules.bonuses[0] || null;
  const groups = picksAt(picks, postDate(t));
  return rules.bonuses.find((b) => byMethod(b) && (b.slot != null ? !!GROUPS[groups[b.slot]]?.[1].includes(typeOf(t)) : b.categories === '*'
    ? !b.except.includes(typeOf(t))
    : b.categories.includes(typeOf(t)))) || null;
}

/** Returns { byTxn: Map(id -> earning), usage: Map('period|capId' -> cents used) }. */
export function computeMiles(card, txns) {
  const { rules } = card;
  const capDate = (t) => (rules.capDate === 'txn' ? t.date : postDate(t));
  const round = rules.pointRounding === 'nearest' ? nearestPts : floorPts;
  const byTxn = new Map();
  const capTotals = new Map();
  const running = new Map();

  // Spend that counts after rounding, as [total before, total after]. Spend the bank adds up over the month is rounded on its running total.
  const counted = (t, cents, key, monthly) => {
    if (!monthly && !rules.roundMonthly && !rules.monthlyCategories.includes(typeOf(t))) return [0, floorTo(cents, rules.blockCents)];
    const k = `${monthOf(postDate(t))}|${monthly || rules.roundMonthly ? '' : typeOf(t)}|${key}`;
    const before = running.get(k) || 0;
    running.set(k, before + cents);
    return [floorTo(before, rules.blockCents), floorTo(before + cents, rules.blockCents)];
  };

  const list = txns
    .filter((t) => t.accountId === card.id && !t.history && (t.type === 'expense' || t.type === 'refund'))
    .sort((a, b) => cmp(capDate(a), capDate(b)) || cmp(a.date, b.date) || (a.createdAt - b.createdAt) || cmp(a.id, b.id));

  for (const t of list) {
    const mode = t.milesMode || 'auto';
    const sign = t.type === 'refund' ? -1 : 1;
    if (mode === 'exact') {
      const miles = sign * (t.milesExact || 0);
      byTxn.set(t.id, { miles, points: miles * rules.ratio.points / rules.ratio.miles, label: 'Exact Figure' });
      continue;
    }
    if (mode === 'none' || (mode === 'auto' && rules.excluded.includes(typeOf(t)))) {
      byTxn.set(t.id, { miles: 0, points: 0, label: 'Earns Nothing' });
      continue;
    }
    const cents = sign * t.amountCents;
    const baseRate = t.foreign ? rules.base.foreign : rules.base.local;
    const [from, to] = counted(t, cents, `base${baseRate}`);
    const basePts = round(to / 100 * baseRate) - round(from / 100 * baseRate);

    let bonusPts = 0;
    let label = 'Base Rate'; let bonusLeft = 'all';
    const bonus = findBonus(rules, t, card.picks);
    if (bonus) {
      const [start, end] = counted(t, cents, `bonus-${bonus.capId || bonus.id}`, rules.bonusMonthly);
      const eligible = end - start;
      let part = eligible;
      const cap = rules.caps.find((c) => c.id === bonus.capId);
      if (cap) {
        const k = `${periodKey(card, capDate(t))}|${cap.id}`;
        const before = capTotals.get(k) || 0;
        // A refund of an earlier period's purchase takes back its bonus, but doesn't add room to this period.
        capTotals.set(k, Math.max(0, before + eligible));
        part = Math.min(before + eligible, cap.limitCents) - Math.min(before, cap.limitCents);
      }
      bonusPts = round(part / 100 * Math.max(0, bonus.rate - baseRate));
      if (eligible && part !== eligible) bonusLeft = part ? 'some' : 'none';
      if (eligible && !part) label = 'Cap Used, Base Rate';
      else { const name = (bonus.slot != null && GROUPS[picksAt(card.picks, postDate(t))[bonus.slot]]?.[0]) || bonus.name; label = part === eligible ? name : `${name}, part over cap`; }
    }
    const points = basePts + bonusPts;
    byTxn.set(t.id, { points, miles: toMiles(points, rules), label, ...(bonusLeft !== 'all' && { bonusLeft }) });
  }

  const usage = new Map();
  for (const [k, v] of capTotals) {
    const cap = rules.caps.find((c) => k.endsWith(`|${c.id}`));
    usage.set(k, Math.min(v, cap.limitCents));
  }
  return { byTxn, usage };
}
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export const sumMiles = (result, filter = () => true) => {
  let n = 0;
  for (const [id, e] of result.byTxn) if (filter(id)) n += e.miles;
  return wholeMiles(n);
};

/** What one candidate transaction would earn on `card`, given what is already recorded. */
export function previewMiles(card, txns, candidate) {
  const others = txns.filter((t) => t.id !== candidate.id);
  return computeMiles(card, [...others, { ...candidate, accountId: card.id }]).byTxn.get(candidate.id);
}

export function capStatus(card, result, date) {
  const key = periodKey(card, date);
  return card.rules.caps.map((raw) => {
    const cap = raw.slot == null ? raw : { ...raw, name: GROUPS[picksAt(card.picks, date)[raw.slot]]?.[0] || raw.name };
    const used = result.usage.get(`${key}|${cap.id}`) || 0;
    return { ...cap, used, left: cap.limitCents - used };
  });
}
