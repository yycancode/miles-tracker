/** Bonus categories a bank lets you choose between, and the types of shop each covers. */
export const GROUPS = {
  beauty: ['Beauty & Wellness', ['beauty', 'health']], dining: ['Dining', ['dining', 'delivery']], entertainment: ['Entertainment', ['entertainment']],
  family: ['Family', ['groceries']], fashion: ['Fashion', ['fashion']], transport: ['Transport', ['ride', 'transit', 'petrol']], travel: ['Travel', ['travel']],
};
export const LAST_CHECKED = '2027-01-01';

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
const common = {
  blockCents: 500, pointRounding: 'floor', roundMonthly: false, monthlyCategories: [],
  capPeriod: 'calendar', capDate: 'post', excluded: EXCLUDED, bonuses: [], caps: [],
};
/** `slot` is which of your chosen categories a bonus and its cap are for. */
const chosen = (count, limitCents) => ({
  choose: count, bonusMonthly: true,
  caps: Array.from({ length: count }, (_, i) => ({ id: `choice${i + 1}`, name: count > 1 ? `Chosen Category ${i + 1}` : 'Chosen Category', slot: i, limitCents })),
  bonuses: Array.from({ length: count }, (_, i) => ({ id: `choice${i + 1}`, name: count > 1 ? `Chosen Category ${i + 1}` : 'Chosen Category', slot: i, rate: 2, capId: `choice${i + 1}`, methods: METHODS.map((m) => m.id), categories: [], except: [] })),
});
const LADYS = {
  color: '#9c2f45', sources: ['https://www.uob.com.sg/assets/pdfs/ladys-cards-tcs.pdf', 'https://mainlymiles.com/2026/10/26/uob-ladys-cards-review-2026/'],
  notes: ['The bonus goes by the shop’s own code with the bank, so some purchases may not earn it.', 'Travel covers airlines and hotels only. Family covers supermarkets, grocers and children’s clothes.',
    'The bonus is rounded on the month’s total, according to MainlyMiles. UOB’s terms don’t say.', 'Extra miles from a Lady’s Savings Account aren’t included.'],
};
const ML = 'https://milelion.com/2026';
const MM = 'https://mainlymiles.com';

export const PRESETS = [
  {
    id: 'uob-pv', name: 'UOB Preferred Visa', picture: 'uob-pv.jpg', color: '#1f3f77',
    sources: [`${ML}/03/29/review-uob-preferred-platinum-visa-card/`, `${MM}/review/uob-preferred-visa`],
    notes: ['Formerly UOB Preferred Platinum Visa.', 'Tapping the physical card earns only the base rate. Use your phone or watch.',
      'Bus and MRT fares are assumed to share the phone tap cap and are rounded on the monthly total.',
      'Petrol at Shell and SPC, and recurring online payments, are reported as excluded. Set those expenses yourself.'],
    rules: { ...common, pointName: 'UNI$', base: { local: 0.2, foreign: 0.2 }, ratio: { points: 1, miles: 2 },
      monthlyCategories: ['transit'],
      caps: [{ id: 'tap', name: 'Phone Tap', limitCents: 60000 }, { id: 'online', name: 'Selected Online', limitCents: 60000 }],
      bonuses: [
        { id: 'tap', name: 'Phone Tap', rate: 2, capId: 'tap', methods: ['tap'], categories: '*', except: [] },
        { id: 'online', name: 'Selected Online', rate: 2, capId: 'online', methods: ['online', 'inapp'],
          categories: ['dining', 'delivery', 'groceries', 'fashion', 'shopping', 'entertainment'], except: [] },
      ] },
  },
  {
    id: 'citi-rewards', name: 'Citi Rewards Mastercard', picture: 'citi-rewards.jpg', color: '#0d6a8b',
    sources: [`${ML}/12/21/review-citi-rewards-credit-card/`],
    notes: ['The cap resets with your statement, so the statement day must be right.',
      'The reviews don’t say whether the cap goes by transaction or posting date. Posting date is assumed.',
      'Some recurring payments may not earn the bonus.', 'A batch of Citi Rewards Visa cards retires on 24 Feb 2027.'],
    rules: { ...common, pointName: 'ThankYou Points', base: { local: 1, foreign: 1 }, ratio: { points: 5, miles: 2 },
      blockCents: 100, capPeriod: 'statement',
      caps: [{ id: 'main', name: 'Online & Fashion', limitCents: 100000 }],
      bonuses: [
        { id: 'fashion', name: 'Department Stores & Clothing', rate: 10, capId: 'main', methods: ['online', 'tap', 'card'], categories: ['fashion'], except: [] },
        { id: 'online', name: 'Online', rate: 10, capId: 'main', methods: ['online'], categories: '*', except: ['travel', 'transit'] },
      ] },
  },
  {
    id: 'dbs-wwmc', name: 'DBS Woman’s World Card', color: '#8a2f4f',
    sources: [`${ML}/08/11/review-dbs-womans-world-card/`],
    notes: ['The cap goes by transaction date. Purchases on the first or last day of a month can land in the neighbouring month.',
      'Points expire after about 12 to 15 months.'],
    rules: { ...common, pointName: 'DBS Points', base: { local: 0.2, foreign: 0.6 }, ratio: { points: 1, miles: 2 },
      blockCents: 1, capDate: 'txn',
      caps: [{ id: 'online', name: 'Online', limitCents: 100000 }],
      bonuses: [{ id: 'online', name: 'Online', rate: 2, capId: 'online', methods: ['online', 'inapp'], categories: '*', except: [] }] },
  },
  {
    id: 'hsbc-revo', name: 'HSBC Revolution', picture: 'hsbc-revo.jpg', color: '#a3302b',
    sources: [`${MM}/review/hsbc-revo`],
    notes: ['Miles use the KrisFlyer rate of 3 points to 1 mile, so the advertised 4 mpd works out to about 3.33. For partners at 2.5 points, change the conversion to 5 points = 2 miles.',
      'Physical card payments are assumed to be tapped. Inserting the chip earns only the base rate.',
      'Fast food and supermarkets don’t earn the bonus. The higher rate for S$50,000 deposits isn’t included.'],
    rules: { ...common, pointName: 'HSBC points', base: { local: 1, foreign: 1 }, ratio: { points: 3, miles: 1 },
      blockCents: 100, roundMonthly: true,
      caps: [{ id: 'main', name: 'Bonus Spend', limitCents: 100000 }],
      bonuses: [{ id: 'main', name: 'Bonus Categories', rate: 10, capId: 'main', methods: ['online', 'inapp', 'tap', 'card'],
        categories: ['dining', 'delivery', 'fashion', 'shopping', 'ride', 'travel'], except: [] }] },
  },
  {
    id: 'uob-prvi', name: 'UOB PRVI Miles', picture: 'uob-prvi.jpg', color: '#3c3a6e',
    sources: [`${MM}/2026/10/09/uob-prvi-miles-review-2026/`],
    notes: ['Spend in IDR, MYR, THB or VND earns 3 mpd. Enter the exact miles on those expenses.',
      'Foreign charges processed in Singapore earn the local rate.'],
    rules: { ...common, pointName: 'UNI$', base: { local: 0.7, foreign: 1.2 }, ratio: { points: 1, miles: 2 } },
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
    sources: [`${MM}/review/dbs-altitude`], notes: ['DBS Points earned on this card don’t expire.'],
    rules: { ...common, pointName: 'DBS Points', base: { local: 0.65, foreign: 1.1 }, ratio: { points: 1, miles: 2 }, blockCents: 1 },
  },
  {
    id: 'citi-pm', name: 'Citi PremierMiles', picture: 'citi-pm.jpg', color: '#22604f',
    sources: [`${MM}/2026/04/29/citi-premiermiles-card-review-2026/`], notes: ['Citi Miles don’t expire while the card is active.'],
    rules: { ...common, pointName: 'Citi Miles', base: { local: 1.2, foreign: 2.2 }, ratio: { points: 1, miles: 1 },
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
