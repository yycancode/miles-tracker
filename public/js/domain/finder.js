import { previewMiles } from './miles.js';

export const livePromos = (place, today) => place.promos.filter((p) => p.from <= today && p.until >= today);

/** Miles per S$1 for one way of paying today, using a promotion while it runs. */
export function rateFor(place, way, today) {
  const promo = livePromos(place, today).find((p) => p.way === way.id && p.rate);
  return { rate: promo?.rate ?? way.rate, promo };
}
/** Whole miles for an amount. Rates have at most two decimals. */
export const placeMiles = (amountCents, rate) => Math.floor(amountCents * Math.round(rate * 100) / 10000);

/** Your cards for this purchase, best first, using what's left of each cap. */
export const rankCards = (cards, txns, purchase) => cards
  .map((card) => { const e = previewMiles(card, txns, { id: 'preview', type: 'expense', createdAt: Number.MAX_SAFE_INTEGER, milesMode: 'auto', foreign: false, ...purchase }); return { card, miles: Math.floor(e.miles + 1e-9), label: e.label }; })
  .sort((a, b) => b.miles - a.miles);
