import { h, icon, sheet, field, input, moneyInput, select, checks, button, empty, ask, attempt, toast } from '../ui.js';
import { model, store, newId } from '../model.js';
import { PRESETS, CATEGORIES, METHODS, presetById, presetRules, LAST_CHECKED } from '../presets.js';
import { money, count, parseCents, centsInput } from '../domain/money.js';
import { showDate, showDay, isDate } from '../domain/dates.js';
import { mpd } from '../domain/miles.js';
import { closeFor } from '../domain/cycles.js';
import { openTxn, payPreset } from './txn-form.js';
import { capBars, billDates } from './bills.js';

const STATUS = { open: 'In progress', upcoming: 'Coming up', ready: 'Ready to pay', overdue: 'Overdue', paid: 'Paid' };

export function miles() {
  const m = model();
  const find = h('a', { class: 'notice', href: '#finder' }, h('span', {}, h('strong', {}, 'Miles finder'), h('small', {}, 'Extra miles from Pelago, Kris+, HeyMax and more')), icon('right'));
  if (!m.cards.length) return [empty('No cards yet. Add one to track its miles, caps and due dates.', button('Add card', () => openCard(), 'primary')), find];
  return [h('div', { class: 'hero' }, h('p', {}, 'Estimated miles'), h('p', { class: 'big num' }, count(m.cards.reduce((n, c) => n + c.miles, 0)))), find,
    h('div', { class: 'card-grid' }, m.cards.map(cardPanel)), h('div', { class: 'toolbar' }, button('Add card', () => openCard()))];
}

/** A card's statements with Pay buttons, newest first. */
export function statementList(c) {
  const shown = c.statements.filter((s) => s.open || s.remainingCents > 0 || s.amountCents);
  const note = (s) => (s.remainingCents > 0 && s.paidCents > 0 ? `${money(s.remainingCents)} left to pay` : s.status === 'upcoming' ? `Pay on ${showDay(s.payDate)}` : s.open && s.paidCents > 0 ? 'Paid so far' : STATUS[s.status]);
  const ready = (s) => s.status === 'ready' || s.status === 'overdue';
  const row = (s) => h('li', { class: 'item bill' },
    h('span', { class: 'grow' }, h('strong', { class: s.status === 'overdue' ? 'warn' : '' }, s.status === 'overdue' ? 'Overdue' : note(s)),
      s.status === 'overdue' && s.paidCents > 0 && h('small', {}, note(s)), billDates(s)),
    h('button', { type: 'button', class: 'link num', onclick: () => openStatement(c, s), 'aria-label': `${money(s.amountCents)}, edit billed amount` }, money(s.amountCents), h('small', {}, s.billedCents == null ? 'Estimated' : 'Billed')),
    s.remainingCents > 0 && button(ready(s) ? 'Pay' : 'Pay early', () => openTxn(null, payPreset(c, s)), ready(s) ? 'small primary' : 'small'));
  return [h('ul', { class: 'list' }, shown.slice(0, 3).map(row)),
    shown.length > 3 && h('details', { class: 'pad' }, h('summary', {}, `${shown.length - 3} older`), h('ul', { class: 'list' }, shown.slice(3).map(row)))];
}

function cardPanel(c) {
  return h('article', { class: 'card', vars: { '--card': presetById(c.presetId).color } },
    h('header', {}, h('div', { class: 'grow' }, h('h2', {}, c.name), c.last4 && h('p', {}, `Ending ${c.last4}`)), button('Edit', () => openCard(c), 'on-card')),
    h('dl', { class: 'pair' }, h('div', {}, h('dt', {}, 'Owed'), h('dd', { class: 'num' }, money(c.owed))), h('div', {}, h('dt', {}, 'Estimated miles'), h('dd', { class: 'num' }, count(c.miles)))),
    c.caps.length > 0 && h('div', { class: 'pad' }, capBars(c), h('p', { class: 'muted' }, c.rules.capPeriod === 'statement' ? `Caps reset after ${showDay(closeFor(model().today, c.statementDay))}` : 'Caps reset on the 1st of the month')),
    h('h3', { class: 'pad' }, 'Statements'), statementList(c));
}

function openStatement(c, s) {
  const billed = moneyInput({ value: centsInput(s.billedCents), placeholder: (s.estimatedCents / 100).toFixed(2) });
  sheet({ title: `Statement, ${showDate(s.closeDate)}`,
    body: [h('p', {}, `Your entries from ${showDate(s.startDate)} to ${showDate(s.closeDate)} add up to ${money(s.estimatedCents)}.`),
      field('Amount on the bank’s statement', billed, 'New charges for this statement period only, not balances from earlier statements. Leave blank to use the estimate.')],
    onSave() {
      const v = billed.value.trim() ? parseCents(billed.value, { allowNegative: true }) : null;
      if (billed.value.trim() && v == null) return 'Enter an amount, such as 540.20.';
      // Clear any record saved under an earlier statement day for the same period.
      const old = store.state.statements.filter((r) => !r.deleted && r.cardId === c.id && r.id !== s.id && r.closeDate >= s.startDate && r.closeDate <= s.closeDate);
      old.forEach((r) => store.remove('statements', r.id));
      store.put('statements', { id: s.id, cardId: c.id, closeDate: s.closeDate, statementDay: c.statementDay, billedCents: v });
    } });
}

export function openCard(existing) {
  const c = existing || { id: newId(), name: '', presetId: PRESETS[0].id, last4: '', statementDay: null, dueMode: 'days', dueValue: 25, openingOwedCents: 0, openingDate: model().today, openingMiles: 0 };
  let editor;
  const rulesBox = h('div');
  const drawRules = (id, rules) => { editor = rulesEditor(id, rules); rulesBox.replaceChildren(editor.el); };
  const name = input({ value: c.name || PRESETS[0].name, maxlength: 60 });
  const preset = select(PRESETS.map((p) => [p.id, p.name]), c.presetId, { onchange: () => {
    if (PRESETS.some((p) => p.name === name.value) || !name.value) name.value = presetById(preset.value).name;
    drawRules(preset.value, presetRules(preset.value));
  } });
  drawRules(c.presetId, c.rules || presetRules(c.presetId));
  const last4 = input({ inputmode: 'numeric', maxlength: 4, value: c.last4 || '', placeholder: 'Optional' });
  const day = input({ inputmode: 'numeric', maxlength: 2, value: c.statementDay ?? '' });
  const mode = select([['days', 'After statement'], ['fixed', 'On a fixed day']], c.dueMode, { onchange: () => labelDue() });
  const due = input({ inputmode: 'numeric', maxlength: 2, value: c.dueValue });
  const dueField = field('', due);
  const labelDue = () => { dueField.querySelector('label').textContent = mode.value === 'days' ? 'Number of days' : 'Day of month'; };
  labelDue();
  const payOn = select([['due', 'Payment due date'], ['statement', 'Statement date'], ['custom', 'Another day']], c.payOn || 'due', { onchange: () => showPayDay() });
  const payDay = input({ inputmode: 'numeric', maxlength: 2, value: c.payDay ?? '' });
  const payDayField = field('Day of month', payDay);
  const showPayDay = () => { payDayField.hidden = payOn.value !== 'custom'; };
  showPayDay();
  const accounts = model().accounts;
  const payFrom = select([['', 'Choose each time'], ...accounts.map((a) => [a.id, a.name])], accounts.some((a) => a.id === c.payFromId) ? c.payFromId : '');
  const owed = moneyInput({ value: c.openingOwedCents ? centsInput(c.openingOwedCents) : '' });
  const owedDate = input({ type: 'date', value: c.openingDate });
  const miles = input({ inputmode: 'numeric', value: c.openingMiles || '' });
  sheet({ title: existing ? 'Edit card' : 'Add card',
    body: [field('Card type', preset), h('div', { class: 'cols' }, field('Name', name), field('Last 4 digits', last4)),
      field('Statement day', day, 'The day of the month your statement closes, 1 to 31.'),
      h('div', { class: 'cols' }, field('Payment due', mode), dueField),
      h('div', { class: 'cols' }, field('Pay on', payOn), payDayField),
      h('p', { class: 'hint' }, 'The bill moves to “Ready to pay” from this day. You confirm each payment, and can always pay early.'),
      accounts.length > 0 && field('Usually pay from', payFrom),
      h('h3', {}, 'Starting point'),
      h('div', { class: 'cols' }, field('Already owed', owed), field('As of', owedDate)),
      h('p', { class: 'hint' }, 'The amount goes on the statement that covers this date. For a bill you’ve already received, use a date within that bill’s period.'),
      field('Miles you already have', miles, 'Convert points to miles first.'), rulesBox],
    onSave() {
      const whole = (el, max) => (/^\d+$/.test(el.value.trim()) && +el.value >= 1 && +el.value <= max ? +el.value : null);
      if (!name.value.trim()) return 'Enter a name.';
      if (!/^(\d{4})?$/.test(last4.value)) return 'Enter exactly 4 digits, or leave it blank.';
      const statementDay = whole(day, 31); if (!statementDay) return 'Enter a statement day from 1 to 31.';
      const dueValue = whole(due, mode.value === 'days' ? 60 : 31); if (!dueValue) return 'Enter a valid payment due number.';
      const payDayValue = payOn.value === 'custom' ? whole(payDay, 31) : null; if (payOn.value === 'custom' && !payDayValue) return 'Enter the day you want to pay, from 1 to 31.';
      const openingOwedCents = owed.value.trim() ? parseCents(owed.value, { allowNegative: true }) : 0;
      if (openingOwedCents == null) return 'Enter the amount already owed, such as 540.20.';
      if (!isDate(owedDate.value)) return 'Choose an “as of” date.';
      const mText = miles.value.trim().replace(/,/g, '') || '0'; if (!/^-?\d{1,9}$/.test(mText)) return 'Enter miles as a whole number.';
      const r = editor.read(); if (typeof r === 'string') return r;
      store.put('cards', { id: c.id, name: name.value.trim(), presetId: preset.value, last4: last4.value, statementDay, dueMode: mode.value, dueValue, payOn: payOn.value, payDay: payDayValue, payFromId: payFrom.value || null, openingOwedCents, openingDate: owedDate.value, openingMiles: Number(mText), rules: r });
      toast(existing ? 'Card updated' : 'Card added');
    },
    onDelete: existing && (async () => await ask(`Delete ${c.name}?`, 'Its miles, caps and statements disappear. Its expenses stay in your history and budget.', 'Delete card') && attempt(() => store.remove('cards', c.id))),
    deleteLabel: 'Delete card' });
}

function rulesEditor(presetId, rules) {
  const p = presetById(presetId);
  const r = structuredClone(rules);
  const numIn = (v) => input({ inputmode: 'decimal', value: String(v), oninput: () => show() });
  const local = numIn(r.base.local); const foreign = numIn(r.base.foreign);
  const pts = numIn(r.ratio.points); const mi = numIn(r.ratio.miles);
  const period = select([['calendar', 'Each calendar month'], ['statement', 'Each statement']], r.capPeriod);
  const basis = select([['post', 'Posting date'], ['txn', 'Transaction date']], r.capDate);
  const caps = r.caps.map((c) => ({ c, el: moneyInput({ value: centsInput(c.limitCents) }) }));
  const cats = CATEGORIES.map((c) => [c.id, c.name]);
  const none = checks(cats, r.excluded);
  const bonuses = r.bonuses.map((b) => ({ b, rate: numIn(b.rate), methods: checks(METHODS.map((x) => [x.id, x.name]), b.methods),
    cats: checks(cats, b.categories === '*' ? cats.map(([id]) => id).filter((id) => !b.except.includes(id)) : b.categories) }));
  const value = (el) => (/^\d+(\.\d+)?$/.test(el.value.trim()) ? Number(el.value) : NaN);
  const summary = h('p', { class: 'muted' });
  function show() {
    const x = { ratio: { points: value(pts), miles: value(mi) } };
    const f = (el) => { const n = mpd(value(el), x); return Number.isFinite(n) ? n : '–'; };
    summary.textContent = `Miles per dollar: ${f(local)} local, ${f(foreign)} foreign${bonuses.length ? `, ${[...new Set(bonuses.map((b) => f(b.rate)))].join(' or ')} bonus` : ''}.`;
  }
  show();
  const el = h('section', {}, h('h3', {}, 'Miles rules'), summary,
    p.notes.length > 0 && h('ul', { class: 'notes' }, p.notes.map((n) => h('li', {}, n))),
    p.sources.length > 0 && h('p', { class: 'hint' }, `From published reviews checked on ${showDate(LAST_CHECKED)}, not the bank’s own terms. `, p.sources.map((s, i) => [i > 0 && ', ', h('a', { href: s, target: '_blank', rel: 'noreferrer' }, new URL(s).hostname)])),
    h('details', { open: presetId === 'custom' }, h('summary', {}, 'Edit rules'),
      h('p', { class: 'hint' }, `Rates are in ${r.pointName} per S$1.`),
      h('div', { class: 'cols' }, field('Base rate, local', local), field('Base rate, foreign', foreign)),
      h('div', { class: 'cols' }, field('Points', pts), field('Convert to this many miles', mi)),
      caps.length > 0 && h('div', { class: 'cols' }, field('Caps reset', period), field('Caps go by', basis)),
      caps.map(({ c, el: x }) => field(`${c.name} cap`, x)),
      bonuses.map((b) => h('fieldset', {}, h('legend', {}, `Bonus: ${b.b.name}`), field('Rate', b.rate), h('p', { class: 'label' }, 'Ways of paying'), b.methods.el, h('p', { class: 'label' }, 'Categories'), b.cats.el)),
      h('fieldset', {}, h('legend', {}, 'Earns nothing'), none.el)));
  return { el, read() {
    const all = [local, foreign, pts, mi, ...bonuses.map((b) => b.rate)].map(value);
    if (all.some(Number.isNaN)) return 'Enter every miles rate as a number, such as 0.4.';
    if (!value(pts) || !value(mi)) return 'The points conversion can’t be zero.';
    const limits = caps.map((c) => parseCents(c.el.value)); if (limits.includes(null)) return 'Enter each cap as an amount, such as 600.';
    r.base = { local: value(local), foreign: value(foreign) }; r.ratio = { points: value(pts), miles: value(mi) };
    r.capPeriod = period.value; r.capDate = basis.value; r.excluded = none.get();
    r.caps = caps.map(({ c }, i) => ({ ...c, limitCents: limits[i] }));
    r.bonuses = bonuses.map(({ b, rate, methods, cats: k }) => ({ ...b, rate: value(rate), methods: methods.get(), categories: k.get(), except: [] }));
    return r;
  } };
}
