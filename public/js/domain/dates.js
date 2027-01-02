// Calendar dates are plain 'YYYY-MM-DD' strings. They never pass through local time.
const pad = (n) => String(n).padStart(2, '0');
const toUTC = (d) => { const [y, m, day] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, day)); };
const fromUTC = (d) => d.toISOString().slice(0, 10);

export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Builds a date, falling back to the month's last day when `day` is too large. */
export const makeDate = (y, m, day) => `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`;
export const isDate = (s) => typeof s === 'string' && /^(19|20)\d\d-\d\d-\d\d$/.test(s)
  && !Number.isNaN(toUTC(s).getTime()) && fromUTC(toUTC(s)) === s;
export const addDays = (d, n) => { const x = toUTC(d); x.setUTCDate(x.getUTCDate() + n); return fromUTC(x); };
export const diffDays = (from, to) => Math.round((toUTC(to) - toUTC(from)) / 86400000);
export const monthOf = (d) => d.slice(0, 7);
export const addMonths = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
};
/** Banks let you change some choices once a quarter: January, April, July and October. */
export const quarterStart = (d) => makeDate(Number(d.slice(0, 4)), Math.floor((Number(d.slice(5, 7)) - 1) / 3) * 3 + 1, 1);
export const nextQuarter = (d) => `${addMonths(monthOf(quarterStart(d)), 3)}-01`;
/** Sunday-first weeks that cover a month, as [first day, last day]. */
export const weeksOf = (ym) => {
  const first = `${ym}-01`;
  let d = addDays(first, -toUTC(first).getUTCDay());
  const out = [];
  while (d.slice(0, 7) <= ym) { out.push([d, addDays(d, 6)]); d = addDays(d, 7); }
  return out;
};

/** Today's date in Singapore, whatever timezone the device is in. */
export const today = (now = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
};
const fmt = (opts) => { const f = new Intl.DateTimeFormat('en-SG', { timeZone: 'UTC', ...opts }); return (d) => f.format(toUTC(d)); };
export const showDate = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
export const showDay = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
export const showDayShort = fmt({ day: 'numeric', month: 'short' });
export const showDayMonth = fmt({ day: 'numeric', month: 'long' });
/** Day and month in numbers, such as 02/01. */
export const showDayNumbers = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;
/** What a day is called in a list. `showDay` already has the weekday. */
export const dayHeading = (d, now) => (d === now ? 'Today' : d === addDays(now, -1) ? 'Yesterday' : showDay(d));
const monthShort = fmt({ month: 'short' });
export const showMonthShort = (ym) => monthShort(`${ym}-01`);
const monthFmt = fmt({ month: 'long', year: 'numeric' });
export const showMonth = (ym) => monthFmt(`${ym}-01`);
