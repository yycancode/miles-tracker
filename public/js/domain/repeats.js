import { addDays, addMonths, makeDate } from './dates.js';

export const EVERY = [['day', 'Every day'], ['week', 'Every week'], ['month', 'Every month'], ['year', 'Every year']];

/** The nth date of a repeat. Months and years count from the start, so the 31st returns after short months. */
export function repeatDate({ start, every }, n) {
  if (every === 'day') return addDays(start, n);
  if (every === 'week') return addDays(start, n * 7);
  const [y, m] = addMonths(start.slice(0, 7), every === 'year' ? n * 12 : n).split('-').map(Number);
  return makeDate(y, m, Number(start.slice(8)));
}
const MOST = 20000; // over 50 years of daily entries
export const nextRepeat = (rep, today) => { let n = 0; while (repeatDate(rep, n) <= today && n < MOST) n++; return repeatDate(rep, n); };
export const repeatTxnId = (rep, date) => `rep:${rep.id}:${date}`;

/**
 * Entries that should exist by today but don't. Ids come from the repeat and date, so two devices
 * create the same entry, and one you deleted isn't added again.
 */
export function dueEntries(repeats, existingIds, usable, today) {
  const out = [];
  for (const rep of repeats) {
    if (!usable(rep.template)) continue;
    for (let n = 0; n < MOST; n++) {
      const date = repeatDate(rep, n);
      if (date > today) break;
      const id = repeatTxnId(rep, date);
      if (!existingIds.has(id)) out.push({ ...rep.template, id, date, createdAt: Date.parse(`${date}T00:00:00Z`), updatedAt: 1 });
    }
  }
  return out;
}
