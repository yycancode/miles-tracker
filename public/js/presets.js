/** Bonus categories a bank lets you choose between, and the types of shop each covers. */
export const GROUPS = {
  beauty: ['Beauty & Wellness', ['beauty', 'health']], dining: ['Dining', ['dining', 'delivery']], entertainment: ['Entertainment', ['entertainment']],
  family: ['Family', ['groceries']], fashion: ['Fashion', ['fashion']], transport: ['Transport', ['ride', 'transit', 'petrol']], travel: ['Travel', ['travel']],
};
export const LAST_CHECKED = '2027-01-02';

/** Built-in spending types. Card rules refer to these; your own categories each point at one. */
export const CATEGORIES = [
  ['dining', 'Dining'], ['delivery', 'Food Delivery'], ['groceries', 'Groceries'],
  ['fashion', 'Department Stores & Clothing'], ['shopping', 'Other Shopping'],
  ['ride', 'Taxi & Ride-Hailing'], ['transit', 'Bus & MRT'], ['petrol', 'Petrol'],
  ['travel', 'Flights & Hotels'], ['entertainment', 'Entertainment'], ['subscriptions', 'Subscriptions'],
  ['telco', 'Phone & Internet'], ['health', 'Health & Pharmacy'], ['beauty', 'Beauty & Hair'], ['home', 'Home'],
  ['utilities', 'Utilities'], ['insurance', 'Insurance'], ['hospital', 'Hospital'],
  ['education', 'Education'], ['government', 'Tax & Government'], ['rent', 'Rent'],
  ['donations', 'Donations'], ['topup', 'Wallet Top-Ups'], ['other', 'Other'],
].map(([id, name]) => ({ id, name }));

/** Kinds of account: the group's heading, then what one is called. */
export const ACCOUNT_KINDS = [
  ['cash', 'Cash', 'Cash'], ['bank', 'Bank Accounts', 'Bank Account'], ['savings', 'Savings', 'Savings'], ['debit', 'Debit Cards', 'Debit Card'], ['ewallet', 'E-Wallets', 'E-Wallet'],
  ['investment', 'Investments', 'Investment'], ['cpf', 'CPF', 'CPF'], ['other', 'Other', 'Other'], ['loan', 'Loans', 'Loan'],
];

export const METHODS = [
  { id: 'tap', name: 'Phone Tap' }, { id: 'online', name: 'Online' },
  { id: 'card', name: 'Physical Card' }, { id: 'inapp', name: 'In-App Wallet' },
];

/** What earlier versions called these, so cards saved back then can be updated. */
export const RENAMED = { 'Phone tap': 'Phone Tap', 'Selected online': 'Selected Online', 'Online & fashion': 'Online & Fashion', 'Department stores & clothing': 'Department Stores & Clothing', 'Bonus spend': 'Bonus Spend', 'Bonus categories': 'Bonus Categories' };

const EXCLUDED = ['utilities', 'insurance', 'hospital', 'education', 'government', 'rent', 'donations', 'topup'];
/**
 * Corrections made in version 3.4, for cards added before it. Each one only touches the part that was wrong, and only if it's still
 * as the app set it, so anything a person changed stays.
 */
const same = (a, b) => Array.isArray(a) && a.length === b.length && b.every((x) => a.includes(x));
const noFares = (r) => (same(r.excluded, EXCLUDED) ? { ...r, excluded: [...r.excluded, 'transit'] } : r);
const addFares = (r) => (r.monthlyCategories?.length === 0 ? { ...r, monthlyCategories: ['transit'] } : r);
export const CORRECTIONS = {
  'citi-rewards': (r) => ({ ...noFares(r), bonuses: r.bonuses.map((b) => (b?.id === 'fashion' && same(b.methods, ['online', 'tap', 'card']) ? { ...b, methods: ['online', 'card'] } : b)) }),
  'citi-pm': noFares, 'uob-prvi': addFares,
  'hsbc-revo': (r) => ({ ...r, bonuses: r.bonuses.map((b) => (same(b?.categories, ['dining', 'delivery', 'fashion', 'shopping', 'ride', 'travel']) ? { ...b, categories: b.categories.filter((c) => c !== 'delivery') } : b)) }),
  'uob-pv': (r) => { const tap = r.bonuses.find((b) => b?.id === 'tap' && same(b.methods, ['tap'])); return tap && !r.bonuses.some((b) => b?.id === 'fares') ? { ...r, bonuses: r.bonuses.flatMap((b) => (b === tap ? [b, { ...tap, id: 'fares', name: 'Bus & MRT', methods: ['card'], categories: ['transit'], except: [] }] : [b])) } : r; },
};
const common = {
  blockCents: 500, pointRounding: 'floor', roundMonthly: false, monthlyCategories: [],
  capPeriod: 'calendar', capDate: 'post', excluded: EXCLUDED, bonuses: [], caps: [],
};
/** Citi's exclusion list names SimplyGo, BUS/MRT and TransitLink. */
const CITI_EXCLUDED = [...EXCLUDED, 'transit'];
/** `slot` is which of your chosen categories a bonus and its cap are for. */
const chosen = (count, limitCents) => ({
  choose: count, bonusMonthly: true,
  caps: Array.from({ length: count }, (_, i) => ({ id: `choice${i + 1}`, name: count > 1 ? `Chosen Category ${i + 1}` : 'Chosen Category', slot: i, limitCents })),
  bonuses: Array.from({ length: count }, (_, i) => ({ id: `choice${i + 1}`, name: count > 1 ? `Chosen Category ${i + 1}` : 'Chosen Category', slot: i, rate: 2, capId: `choice${i + 1}`, methods: METHODS.map((m) => m.id), categories: [], except: [] })),
});
const LADYS = {
  color: '#9c2f45', sources: ['https://www.uob.com.sg/assets/pdfs/ladys-cards-tcs.pdf', 'https://mainlymiles.com/2026/10/26/uob-ladys-cards-review-2026/'],
  notes: ['Your category earns the bonus however you pay: phone, card or online. Everything else earns 0.4 mpd.', 'The bonus goes by the shop’s own code with the bank, so some purchases may not earn it. PayPal payments earn nothing.', 'Travel covers airlines and hotels only. Family covers supermarkets, grocers and children’s clothes.',
    'The bonus is rounded on the month’s total, according to MainlyMiles. UOB’s terms don’t say.', 'Extra miles from a Lady’s Savings Account aren’t included.'],
};
const ML = 'https://milelion.com/2026';
const MM = 'https://mainlymiles.com';

export const PRESETS = [
  {
    id: 'uob-pv', name: 'UOB Preferred Visa', picture: 'uob-pv.jpg', color: '#1f3f77',
    sources: ['https://www.uob.com.sg/web-resources/personal/pdf/personal/cards/credit-cards/rewards-cards/uob-preferred-platinum-visa-card/terms-and-conditions-for-preferred-plat-visa.pdf', `${ML}/03/29/review-uob-preferred-platinum-visa-card/`, `${MM}/review/uob-preferred-visa`],
    notes: ['Formerly UOB Preferred Platinum Visa.', 'Tapping your phone or watch earns 4 mpd. Tapping the card itself earns only 0.4 mpd, except on buses and trains.',
      'Online and in-app payments earn 4 mpd only at some types of shop, with their own cap. Recurring payments earn 0.4 mpd.',
      'Online pharmacies earn the bonus, but clinics don’t. Choose the bonus yourself on those expenses.',
      'Bus and MRT fares share the phone tap cap and are added up over the month.',
      'Petrol at Shell and SPC earns nothing. Set those expenses yourself.'],
    rules: { ...common, pointName: 'UNI$', base: { local: 0.2, foreign: 0.2 }, ratio: { points: 1, miles: 2 },
      monthlyCategories: ['transit'],
      caps: [{ id: 'tap', name: 'Phone Tap', limitCents: 60000 }, { id: 'online', name: 'Selected Online', limitCents: 60000 }],
      bonuses: [
        { id: 'tap', name: 'Phone Tap', rate: 2, capId: 'tap', methods: ['tap'], categories: '*', except: [] },
        { id: 'fares', name: 'Bus & MRT', rate: 2, capId: 'tap', methods: ['card'], categories: ['transit'], except: [] },
        { id: 'online', name: 'Selected Online', rate: 2, capId: 'online', methods: ['online', 'inapp'],
          categories: ['dining', 'delivery', 'groceries', 'fashion', 'shopping', 'entertainment'], except: [] },
      ] },
  },
  {
    id: 'citi-rewards', name: 'Citi Rewards Mastercard', picture: 'citi-rewards.jpg', color: '#0d6a8b',
    sources: ['https://www.citibank.com.sg/credit-cards/pdf/rewards-exclusion-list.pdf', `${ML}/12/21/review-citi-rewards-credit-card/`],
    notes: ['Tapping your phone or watch earns 0.4 mpd everywhere.',
      'Using the card itself earns 4 mpd at department stores and shops that mainly sell clothes, shoes or bags, and 0.4 mpd elsewhere.',
      'Citi’s terms don’t rule out phone taps at those shops, but a cardholder reported being refused the bonus, so the app leaves it out.',
      'Online payments earn 4 mpd if you enter the card itself. Apple Pay and Google Pay online or in an app earn 0.4 mpd, and so does travel.',
      'Bus and MRT fares earn nothing.',
      'The cap resets with your statement, so the statement day must be right.',
      'The reviews don’t say whether the cap goes by transaction or posting date. Posting date is assumed.',
      'Some recurring payments may not earn the bonus.', 'A batch of Citi Rewards Visa cards retires on 24 Feb 2027.'],
    rules: { ...common, excluded: CITI_EXCLUDED, pointName: 'ThankYou Points', base: { local: 1, foreign: 1 }, ratio: { points: 5, miles: 2 },
      blockCents: 100, capPeriod: 'statement',
      caps: [{ id: 'main', name: 'Online & Fashion', limitCents: 100000 }],
      bonuses: [
        { id: 'fashion', name: 'Department Stores & Clothing', rate: 10, capId: 'main', methods: ['online', 'card'], categories: ['fashion'], except: [] },
        { id: 'online', name: 'Online', rate: 10, capId: 'main', methods: ['online'], categories: '*', except: ['travel', 'transit'] },
      ] },
  },
  {
    id: 'dbs-wwmc', name: 'DBS Woman’s World Card', color: '#8a2f4f',
    sources: [`${ML}/08/11/review-dbs-womans-world-card/`],
    notes: ['Online payments earn 4 mpd, and so do Apple Pay and Google Pay online or in an app. Tapping your phone or card in a shop earns 0.4 mpd.',
      'The cap goes by transaction date. Purchases on the first or last day of a month can land in the neighbouring month.',
      'Points expire after about 12 to 15 months.'],
    rules: { ...common, pointName: 'DBS Points', base: { local: 0.2, foreign: 0.6 }, ratio: { points: 1, miles: 2 },
      blockCents: 1, capDate: 'txn',
      caps: [{ id: 'online', name: 'Online', limitCents: 100000 }],
      bonuses: [{ id: 'online', name: 'Online', rate: 2, capId: 'online', methods: ['online', 'inapp'], categories: '*', except: [] }] },
  },
  {
    id: 'hsbc-revo', name: 'HSBC Revolution', picture: 'hsbc-revo.jpg', color: '#a3302b',
    sources: ['https://www.hsbc.com.sg/content/dam/hsbc/sg/documents/credit-cards/revolution/offers/revolution-credit-card-reward-points-terms-and-conditions.pdf', `${MM}/review/hsbc-revo`],
    notes: ['Tapping your phone, tapping the card and paying online all earn the bonus, at the types of shop on HSBC’s list.',
      'Miles use the KrisFlyer rate of 3 points to 1 mile, so the advertised 4 mpd works out to about 3.33. For partners at 2.5 points, change the conversion to 5 points = 2 miles.',
      'Physical card payments are assumed to be tapped. Inserting the chip earns only the base rate.',
      'Fast food, food delivery apps, supermarkets, travel agencies, and bus and MRT fares earn only the base rate.',
      'Pharmacies earn the bonus, but clinics don’t. Choose the bonus yourself on those expenses.', 'The higher rate for S$50,000 deposits isn’t included.'],
    rules: { ...common, pointName: 'HSBC points', base: { local: 1, foreign: 1 }, ratio: { points: 3, miles: 1 },
      blockCents: 100, roundMonthly: true,
      caps: [{ id: 'main', name: 'Bonus Spend', limitCents: 100000 }],
      bonuses: [{ id: 'main', name: 'Bonus Categories', rate: 10, capId: 'main', methods: ['online', 'inapp', 'tap', 'card'],
        categories: ['dining', 'fashion', 'shopping', 'ride', 'travel'], except: [] }] },
  },
  {
    id: 'uob-prvi', name: 'UOB PRVI Miles', picture: 'uob-prvi.jpg', color: '#3c3a6e',
    sources: ['https://www.uob.com.sg/assets/pdfs/terms-and-conditions-governing-uob-prvi-miles-card.pdf', `${MM}/2026/10/09/uob-prvi-miles-review-2026/`],
    notes: ['Every way of paying earns the same rate.', 'Bus and MRT fares are added up over the month, as on the Visa and Amex. The Mastercard adds them up every 5 days or S$15, so it may earn a little less.',
      'Petrol at Shell earns nothing, and SPC earns only on the Amex. Set those expenses yourself.',
      'Spend in IDR, MYR, THB or VND earns 3 mpd. Enter the exact miles on those expenses.',
      'Foreign charges processed in Singapore earn the local rate.'],
    rules: { ...common, pointName: 'UNI$', base: { local: 0.7, foreign: 1.2 }, ratio: { points: 1, miles: 2 }, monthlyCategories: ['transit'] },
  },
  {
    id: 'uob-ladys', name: 'UOB Lady’s Card', picture: 'uob-ladys.jpg', ...LADYS,
    rules: { ...common, pointName: 'UNI$', base: { local: 0.2, foreign: 0.2 }, ratio: { points: 1, miles: 2 }, ...chosen(1, 100000) },
  },
  {
    id: 'uob-ladys-solitaire', name: 'UOB Lady’s Solitaire Card', picture: 'uob-ladys-solitaire.jpg', ...LADYS, color: '#3b3338',
    rules: { ...common, pointName: 'UNI$', base: { local: 0.2, foreign: 0.2 }, ratio: { points: 1, miles: 2 }, ...chosen(2, 75000) },
  },
  {
    id: 'dbs-altitude', name: 'DBS Altitude', color: '#36556b',
    sources: [`${MM}/review/dbs-altitude`], notes: ['Every way of paying earns the same rate.', 'Each bus or MRT fare needs to be S$1.54 or more to earn miles, and only on the Visa.', 'DBS Points earned on this card don’t expire.'],
    rules: { ...common, pointName: 'DBS Points', base: { local: 0.65, foreign: 1.1 }, ratio: { points: 1, miles: 2 }, blockCents: 1 },
  },
  {
    id: 'citi-pm', name: 'Citi PremierMiles', picture: 'citi-pm.jpg', color: '#22604f',
    sources: ['https://www.citibank.com.sg/credit-cards/pdf/rewards-exclusion-list.pdf', `${MM}/2026/04/29/citi-premiermiles-card-review-2026/`], notes: ['Every way of paying earns the same rate.', 'Bus and MRT fares earn nothing.', 'Citi Miles don’t expire while the card is active.'],
    rules: { ...common, excluded: CITI_EXCLUDED, pointName: 'Citi Miles', base: { local: 1.2, foreign: 2.2 }, ratio: { points: 1, miles: 1 },
      blockCents: 100, pointRounding: 'nearest' },
  },
  {
    id: 'custom', name: 'Another Card', color: '#565b63', sources: [], notes: ['Set this card’s rates under Miles rules.'],
    rules: { ...common, pointName: 'points', base: { local: 1, foreign: 1 }, ratio: { points: 1, miles: 1 }, blockCents: 100,
      caps: [{ id: 'main', name: 'Bonus Spend', limitCents: 100000 }],
      bonuses: [{ id: 'main', name: 'Bonus Spend', rate: 4, capId: 'main', methods: ['online'], categories: [], except: [] }] },
  },
];
export const presetById = (id) => PRESETS.find((p) => p.id === id) || PRESETS.at(-1);
export const presetRules = (id) => structuredClone(presetById(id).rules);
