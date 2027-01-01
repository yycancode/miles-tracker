import { CATEGORIES } from '../presets.js';

const INCOME = [['salary', 'Salary'], ['bonus', 'Bonus'], ['allowance', 'Allowance'], ['interest', 'Interest & dividends'], ['income-other', 'Other income']];

/** The starting categories. Same ids and a zero edit time everywhere, so any real edit wins a merge. */
export const seedCategories = () => [
  ...CATEGORIES.map((c, i) => ({ id: c.id, name: c.name, kind: 'expense', parentId: null, milesType: c.id, order: i, updatedAt: 0 })),
  ...INCOME.map(([id, name], i) => ({ id, name, kind: 'income', parentId: null, order: i, updatedAt: 0 })),
];

/** Lookups over saved categories. Unknown or deleted ids read as "Other" so old entries still work. */
export function categoryBook(list) {
  const live = list.filter((c) => !c.deleted).sort((a, b) => a.order - b.order || (a.name < b.name ? -1 : 1));
  const byId = new Map(live.map((c) => [c.id, c]));
  const parent = (c) => (c?.parentId && byId.get(c.parentId)) || null;
  const root = (id) => { const c = byId.get(id); return c ? (parent(c) || c).id : id; };
  return {
    get: (id) => byId.get(id),
    name: (id) => byId.get(id)?.name || 'Other',
    fullName: (id) => { const c = byId.get(id); const p = parent(c); return p ? `${p.name}: ${c.name}` : c?.name || 'Other'; },
    root,
    milesType: (id) => { const c = byId.get(id); return c?.milesType || parent(c)?.milesType || 'other'; },
    /** Main categories of a kind. Hidden ones are left out unless asked for. */
    top: (kind, hidden = false) => live.filter((c) => c.kind === kind && !parent(c) && (hidden || !c.hidden)),
    children: (id, hidden = false) => live.filter((c) => c.parentId === id && (hidden || !c.hidden)),
  };
}
