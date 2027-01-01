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

const WORDS = [['delivery', /deliver|foodpanda|deliveroo|grabfood/], ['groceries', /grocer|supermarket|fairprice|market/], ['dining', /food|dining|restaurant|meal|lunch|dinner|breakfast|snack|drink|coffee|kopi|cafe|tea\b|bar\b|eat/],
  ['fashion', /cloth|apparel|fashion|shoe|department/], ['subscriptions', /subscri|netflix|spotify|stream/], ['entertainment', /entertain|movie|cinema|game|hobb|concert|leisure|culture|social/], ['transit', /\bmrt\b|\bbus\b|transit|public transport|train/],
  ['petrol', /petrol|fuel|\bgas\b/], ['ride', /taxi|grab|gojek|ride|transport|\bcar\b|parking/], ['travel', /travel|flight|hotel|holiday|trip|vacation/], ['telco', /phone|mobile|internet|broadband|telco/],
  ['hospital', /hospital/], ['insurance', /insur/], ['health', /health|medic|doctor|dent|pharm|clinic|gym|fitness/], ['utilities', /utilit|electric|water bill/], ['education', /educat|school|tuition|course|book/],
  ['government', /\btax|government|\bfine/], ['rent', /\brent/], ['donations', /donat|charit/], ['topup', /top.?up/], ['home', /home|house|household|furnitur/], ['shopping', /shop|gift|beauty|electronic|present/]];
/** The closest spending type for a category name, or "other". Only a starting point, which can be changed. */
export const guessType = (name) => WORDS.find(([, re]) => re.test(name.toLowerCase()))?.[0] || 'other';
