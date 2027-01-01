// One line-icon set on a 24 by 24 grid. Many shapes come from Lucide (https://lucide.dev, ISC licence).
const dot = (x, y, r) => `M${x + r} ${y}a${r} ${r} 0 1 1 ${-2 * r} 0 ${r} ${r} 0 0 1 ${2 * r} 0z`;

export const ICONS = {
  // Tabs and controls
  transactions: 'M4 3h16v18l-2.7-2-2.6 2-2.7-2-2.7 2-2.6-2L4 21zM8 8h8M8 12h8',
  stats: 'M4 21v-9M12 21V3M20 21v-6',
  accounts: 'M3 21h18M6 17v-6M10 17v-6M14 17v-6M18 17v-6M12 3l8 4.5H4z',
  miles: 'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z',
  more: `${dot(5, 12, 1.2)}${dot(12, 12, 1.2)}${dot(19, 12, 1.2)}`,
  search: `${dot(11, 11, 7)}M16 16l5 5`,
  star: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2-5.6-3.1L6.4 20l1.2-6.2L3 9.5l6.3-.8z',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
  erase: 'M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9.5l5 5M17 9.5l-5 5',
  plus: 'M12 4v16M4 12h16',
  // Spending and income
  dining: 'M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7',
  delivery: `${dot(18.5, 17.5, 3.5)}${dot(5.5, 17.5, 3.5)}${dot(15, 5, 1)}M12 17.5V14l-3-3 4-3 2 3h2`,
  groceries: `${dot(8, 21, 1)}${dot(19, 21, 1)}M2 2h2.1l2.7 12.5a2 2 0 0 0 2 1.5h9.7a2 2 0 0 0 2-1.6L22 7H5.1`,
  fashion: 'M20.4 3.5 16 2a4 4 0 0 1-8 0L3.6 3.5a2 2 0 0 0-1.3 2.2l.6 3.5a1 1 0 0 0 1 .8H6v10a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V10h2.1a1 1 0 0 0 1-.8l.6-3.5a2 2 0 0 0-1.3-2.2z',
  shopping: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  ride: `M5 17H3a1 1 0 0 1-1-1v-4l2.3-4.6A2 2 0 0 1 6 6.3h6.5L16 10l4.5 1.1A2 2 0 0 1 22 13v3a1 1 0 0 1-1 1h-2M9 17h6M4 10.5h12${dot(7, 17, 2)}${dot(17, 17, 2)}`,
  transit: 'M6 3h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM4 11h16M12 3v8M8 17l-2 4M16 17l2 4M8 14h.01M16 14h.01',
  petrol: 'M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5',
  entertainment: 'M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2zM13 5v2M13 11v2M13 17v2',
  subscriptions: 'M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3',
  telco: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  health: 'M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z',
  home: 'M3 10l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22v-9h6v9',
  utilities: 'M13 2 3 14h9l-1 8 10-12h-9z',
  insurance: 'M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V5.5c3 0 5.7-1.3 8-3.5 2.3 2.2 5 3.5 8 3.5zM9 12l2 2 4-4',
  hospital: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  education: 'M22 10 12 5 2 10l10 5zM22 10v6M6 12v5c3 3 9 3 12 0v-5',
  rent: `${dot(7.5, 15.5, 5.5)}M11.4 11.6 21 2M15.5 7.5l3 3L22 7l-3-3`,
  donations: 'M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z',
  topup: 'M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6M17 14h.01',
  other: 'M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4zM7.5 7.5h.01',
  work: 'M16 20V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v15M4 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z',
  growth: 'M22 7l-8.5 8.5-5-5L2 17M16 7h6v6',
  incoming: 'M17 7 7 17M16 17H7V8',
  transfer: 'M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4',
  adjust: `M3 7h10M17 7h4M3 17h4M11 17h10${dot(15, 7, 2)}${dot(9, 17, 2)}`,
  // Places money sits
  card: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM2 10h20',
  cash: `M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z${dot(12, 12, 2)}M6 12h.01M18 12h.01`,
  person: `${dot(12, 7.5, 4)}M4.5 21a7.5 7.5 0 0 1 15 0`,
  wallet: 'M19 7V5a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6M17 14h.01',
  calendar: 'M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM3 10h18M8 2v4M16 2v4',
  budget: `${dot(12, 12, 9)}M12 7v5l3.5 2`,
  split: 'M16 3h5v5M8 3H3v5M21 3l-7.8 7.8a4 4 0 0 0-1.2 2.8V21M3 3l6 6',
  store: 'M3 9l1.5-6h15L21 9M4 12v9h16v-9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9.5 21v-5h5v5',
};
ICONS.travel = ICONS.miles; ICONS.government = ICONS.accounts;

/** Each spending type's tile colour. Related types share one. */
const TONES = {
  dining: 'orange', delivery: 'orange', groceries: 'green', fashion: 'pink', shopping: 'pink', ride: 'indigo', transit: 'indigo', petrol: 'red',
  travel: 'blue', entertainment: 'purple', subscriptions: 'purple', telco: 'teal', health: 'red', home: 'brown', utilities: 'teal', insurance: 'blue',
  hospital: 'red', education: 'brown', government: 'grey', rent: 'brown', donations: 'pink', topup: 'grey', other: 'grey',
};
const INCOME = { salary: 'work', bonus: 'donations', allowance: 'wallet', interest: 'growth' };
const KINDS = { cash: ['cash', 'green'], bank: ['accounts', 'blue'], savings: ['accounts', 'teal'], ewallet: ['telco', 'purple'], investment: ['growth', 'indigo'], cpf: ['insurance', 'brown'], other: ['other', 'grey'], loan: ['home', 'red'], person: ['person', 'grey'] };

/** Icon and colour for a category. Your own categories look like the type they count as. */
export function categoryLook(id, book) {
  const c = book.get(book.root(id)) || book.get(id);
  if (c?.kind === 'income') return [INCOME[c.id] || 'incoming', 'green'];
  const type = book.milesType(id);
  return [ICONS[type] ? type : 'other', TONES[type] || 'grey'];
}
export const kindLook = (kind) => KINDS[kind] || KINDS.other;
