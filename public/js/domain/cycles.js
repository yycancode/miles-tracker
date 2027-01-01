import { makeDate, addDays, addMonths } from './dates.js';

const closeIn = (ym, day) => { const [y, m] = ym.split('-').map(Number); return makeDate(y, m, day); };

/** The statement closing date a transaction falls under. The statement day itself is included. */
export function closeFor(date, statementDay) {
  const ym = date.slice(0, 7);
  const close = closeIn(ym, statementDay);
  return date <= close ? close : closeIn(addMonths(ym, 1), statementDay);
}
export const nextClose = (close, statementDay) => closeIn(addMonths(close.slice(0, 7), 1), statementDay);
export const cycleStart = (close, statementDay) => addDays(closeIn(addMonths(close.slice(0, 7), -1), statementDay), 1);

/**
 * The day a bill becomes ready to pay: the statement date, the due date (the default), or a chosen
 * day of the month. A chosen day is the first one on or after the statement date, never past the due date.
 */
export function payDate(close, due, { payOn, payDay }) {
  if (payOn === 'statement') return close;
  if (payOn !== 'custom') return due;
  const same = closeIn(close.slice(0, 7), payDay);
  const chosen = same >= close ? same : closeIn(addMonths(close.slice(0, 7), 1), payDay);
  return chosen < due ? chosen : due;
}

/** dueMode 'days': N days after closing. 'fixed': the next occurrence of that day of the month. */
export function dueDate(close, { dueMode, dueValue }) {
  if (dueMode === 'days') return addDays(close, dueValue);
  const same = closeIn(close.slice(0, 7), dueValue);
  return same > close ? same : closeIn(addMonths(close.slice(0, 7), 1), dueValue);
}
