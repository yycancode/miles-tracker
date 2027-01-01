/** Friends' part of an entry. The rest is yours. */
export const friendsPart = (t) => (t.split ? t.split.people.reduce((n, p) => n + p.cents, 0) : 0);

/**
 * Works out each friend's cents for a total. Equal and by-shares round friends down, so leftover cents are yours.
 * `mine` and each `weight` are numbers of shares. For exact amounts, the cents given are kept.
 */
export function shareOut(total, { mode, mine = 1, people }) {
  if (mode === 'exact') return { mode, people };
  const all = mine + people.reduce((n, p) => n + p.weight, 0);
  return { mode, mine, people: people.map((p) => ({ ...p, cents: all ? Number(BigInt(total) * BigInt(p.weight) / BigInt(all)) : 0 })) };
}

/** How one entry changes what a friend owes you: up when you paid for them, down when they pay you or pay for you. */
export function personEffect(id, t) {
  if (t.history) return 0;
  const share = t.split?.people.find((p) => p.id === id)?.cents || 0;
  let n = t.type === 'refund' ? -share : share;
  if (t.accountId === id) n += t.type === 'refund' ? t.amountCents : -t.amountCents;
  if (t.type === 'transfer' && t.toId === id) n += t.amountCents;
  return n;
}

/** What a friend still owes, item by item. Anything paid back clears the oldest items first. */
export function outstanding(id, txns) {
  const items = []; let paid = 0;
  for (const t of [...txns].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt))) {
    const n = personEffect(id, t);
    if (n > 0) items.push({ t, cents: n }); else paid -= n;
  }
  for (const i of items) { const used = Math.min(paid, i.cents); i.cents -= used; paid -= used; }
  return items.filter((i) => i.cents > 0);
}
