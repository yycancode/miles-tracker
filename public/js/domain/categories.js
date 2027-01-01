import { CATEGORIES } from '../presets.js';

const INCOME = [['salary', 'Salary'], ['bonus', 'Bonus'], ['allowance', 'Allowance'], ['interest', 'Interest & Dividends'], ['income-other', 'Other Income']];

/** The categories earlier versions started with, for reading their data. Same ids and a zero edit time everywhere, so any real edit wins a merge. */
export const seedCategories = () => [
  ...CATEGORIES.map((c, i) => ({ id: c.id, name: c.name, kind: 'expense', parentId: null, milesType: c.id, order: i, updatedAt: 0 })),
  ...INCOME.map(([id, name], i) => ({ id, name, kind: 'income', parentId: null, order: i, updatedAt: 0 })),
];

/** Removes starting categories that nobody has used or edited, and puts the rest in today's wording. */
export function tidySeeds(data) {
  const list = (k) => (Array.isArray(data[k]) ? data[k].filter((r) => r && typeof r === 'object') : []);
  const live = (k) => list(k).filter((r) => !r.deleted);
  const used = new Set([...live('txns'), ...live('budgets'), ...[...live('favourites'), ...live('repeats')].map((r) => r.template || {})].map((r) => r.category));
  const names = new Map(seedCategories().map((c) => [c.id, c.name]));
  const fromStart = (c) => c?.updatedAt === 0 && names.has(c.id);
  const kept = list('categories').filter((c) => !c.deleted && (!fromStart(c) || used.has(c.id)));
  const parents = new Set(kept.map((c) => c.parentId));
  return data.categories.filter((c) => !fromStart(c) || c.deleted || used.has(c.id) || parents.has(c.id)).map((c) => (fromStart(c) && !c.deleted ? { ...c, name: names.get(c.id) } : c));
}

/** Lookups over saved categories. Entries without one, or with one that's gone, read as "No Category". */
export function categoryBook(list) {
  const live = list.filter((c) => !c.deleted).sort((a, b) => a.order - b.order || (a.name < b.name ? -1 : 1));
  const byId = new Map(live.map((c) => [c.id, c]));
  const parent = (c) => (c?.parentId && byId.get(c.parentId)) || null;
  const root = (id) => { const c = byId.get(id); return c ? (parent(c) || c).id : id; };
  return {
    get: (id) => byId.get(id),
    name: (id) => byId.get(id)?.name || 'No Category',
    fullName: (id) => { const c = byId.get(id); const p = parent(c); return p ? `${p.name}: ${c.name}` : c?.name || 'No Category'; },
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
  ['hospital', /hospital/], ['insurance', /insur/], ['beauty', /beauty|hair|salon|spa\b|massage|cosmetic|skincare/], ['health', /health|medic|doctor|dent|pharm|clinic|gym|fitness/], ['utilities', /utilit|electric|water bill/], ['education', /educat|school|tuition|course|book/],
  ['government', /\btax|government|\bfine/], ['rent', /\brent/], ['donations', /donat|charit/], ['topup', /top.?up/], ['home', /home|house|household|furnitur/], ['shopping', /shop|gift|electronic|present/]];
/** The closest spending type for a category name, or "other". Only a starting point, which can be changed. */
export const guessType = (name) => WORDS.find(([, re]) => re.test(name.toLowerCase()))?.[0] || 'other';
