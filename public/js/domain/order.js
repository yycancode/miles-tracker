/** Kinds of account that are listed together, in the usual order. */
const GROUPS = [
  ['cards', 'Credit Cards', []],
  ['bank', 'Bank and Cash', ['bank', 'savings', 'cash', 'ewallet', 'other']],
  ['invest', 'Investments and CPF', ['investment', 'cpf']],
  ['loans', 'Loans', ['loan']],
  ['debits', 'Debit Cards', ['debit']],
  ['people', 'Friends', ['person']],
];
export const groupOf = (kind) => GROUPS.find(([, , kinds]) => kinds.includes(kind))?.[0];

const place = (x) => x.order ?? Number.MAX_VALUE;
/** In the person's order. Anything never moved stays as it was, at the end. */
export const byOrder = (list) => [...list].sort((a, b) => place(a) - place(b));

/** The groups with something in them. A group sits where its first account does, so only accounts carry an order. */
export function groups({ cards, accounts, debits, people }) {
  const all = [...accounts, ...debits, ...people];
  return GROUPS.map(([key, name, kinds]) => ({ key, name, items: byOrder(key === 'cards' ? cards : kinds.flatMap((k) => all.filter((a) => a.kind === k))) }))
    .filter((g) => g.items.length)
    .sort((a, b) => place(a.items[0]) - place(b.items[0]));
}

const swap = (list, i, by) => { const out = [...list]; [out[i], out[i + by]] = [out[i + by], out[i]]; return out; };
/** Everything is numbered again on each move, so the numbers in a group always run together. */
const numbers = (list) => new Map(list.flatMap((g) => g.items).map((x, n) => [x.id, n]));
export const moveGroup = (list, i, by) => numbers(swap(list, i, by));
export const moveItem = (list, g, i, by) => numbers(list.map((x, n) => (n === g ? { ...x, items: swap(x.items, i, by) } : x)));
