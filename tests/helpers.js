import { presetRules } from '../public/js/presets.js';
export const card = (presetId, extra = {}) => ({
  id: 'c1', name: presetId, presetId, statementDay: 11, dueMode: 'days', dueValue: 25, last4: '',
  openingOwedCents: 0, openingDate: '2027-01-01', openingMiles: 0, rules: presetRules(presetId), updatedAt: 1, ...extra,
});
let n = 0;
export const txn = (amountCents, extra = {}) => ({
  id: `t${++n}`, type: 'expense', amountCents, date: '2027-01-05', accountId: 'c1', category: 'dining',
  method: 'tap', createdAt: n, updatedAt: 1, ...extra,
});
