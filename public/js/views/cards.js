import { h, icon, tile, section, sheet, field, input, moneyInput, select, checks, button, empty, ask, attempt, toast } from '../ui.js';
import { model, store, newId } from '../model.js';
import { PRESETS, CATEGORIES, METHODS, presetById, presetRules, LAST_CHECKED } from '../presets.js';
import { money, count, parseCents, centsInput } from '../domain/money.js';
import { monthOf, showDate, showDay, isDate } from '../domain/dates.js';
import { mpd } from '../domain/miles.js';
import { closeFor } from '../domain/cycles.js';
import { openTxn, payPreset } from './txn-form.js';
import { capBars, billDates } from './bills.js';
import { effect, owedBefore } from '../domain/ledger.js';
import { guessPreset } from '../domain/import.js';
import { period, monthNav, swipe, totals, dayGroups } from './shared.js';

const STATUS = { open: 'In progress', upcoming: 'Coming up', ready: 'Ready to pay', overdue: 'Overdue', paid: 'Paid' };

/** A card drawn in its own colour. In the stack, only the top edge of each shows until the last. */
const face = (c, tag = 'div', props = {}) => h(tag, { class: 'face', vars: { '--card': presetById(c.presetId).color }, ...props },
  h('span', { class: 'between' }, h('span', { class: 'grow' }, h('strong', {}, c.name), h('small', {}, c.last4 ? `Ending ${c.last4}` : 'Credit card')), h('span', { class: 'right num' }, h('strong', {}, count(c.miles)), h('small', {}, 'miles'))),
  h('span', { class: 'between' }, h('small', {}, 'Owed'), h('strong', { class: 'num' }, money(c.owed))));

export function miles() {
  const m = model();
  const find = h('div', { class: 'list' }, h('a', { class: 'item entry', href: '#finder' }, tile(['search', 'blue']), h('span', { class: 'grow' }, 'Miles finder', h('small', {}, 'Extra miles from Pelago, Kris+, HeyMax and more')), icon('right')));
  if (!m.cards.length) return [empty('No cards yet. Add one to track its miles, caps and due dates.', button('Add card', () => openCard(), 'primary')), find];
  return [h('p', { class: 'lead' }, h('strong', { class: 'num' }, count(m.cards.reduce((n, c) => n + c.miles, 0))), ' estimated miles'),
    h('ul', { class: 'wallet' }, m.cards.map((c) => h('li', {}, face(c, 'a', { href: `#card/${encodeURIComponent(c.id)}` })))), find,
    h('div', { class: 'toolbar' }, button('Add card', () => openCard()))];
}

const gone = (back) => ({ title: 'Card', back, body: empty('This card was deleted.') });
/** Which tab a card was opened from, so its statements lead back the same way. */
let home = 'miles';
/** One card: what to pay, caps left, then this month's entries. */
export function cardPage(redraw, id, back = 'miles') {
  const m = model(); const c = m.cards.find((x) => x.id === id);
  if (!c) return gone(back);
  home = back;
  const list = m.txns.filter((t) => monthOf(t.date) === period.value && (t.accountId === id || t.toId === id));
  const changes = list.map((t) => effect(id, t)); const sum = (f) => Math.abs(changes.filter(f).reduce((a, b) => a + b, 0));
  const due = c.statements.filter((s) => s.open || s.remainingCents > 0);
  return { title: c.name, back, actions: [button('Edit', () => openCard(c), 'quiet')], body: h('div', { class: 'card-page' }, face(c),
    section('To pay', null, h('ul', { class: 'list' }, due.map((s) => statementRow(c, s)), h('li', {}, h('a', { class: 'item', href: `#statements/${encodeURIComponent(id)}` }, h('span', { class: 'grow' }, 'All statements'), icon('right'))))),
    c.caps.length > 0 && section('Bonus caps', null, h('div', { class: 'list' }, capBars(c)), h('p', { class: 'hint inset' }, c.rules.capPeriod === 'statement' ? `Caps reset after ${showDay(closeFor(m.today, c.statementDay))}.` : 'Caps reset on the 1st of the month.')),
    section('Entries', null, swipe(h('div', { class: 'ledger' }, monthNav(redraw), totals([['Payments & refunds', sum((n) => n > 0), 'in'], ['Purchases', sum((n) => n < 0), 'out']]),
      list.length ? dayGroups(list, m, { forId: id }) : h('p', { class: 'muted' }, 'Nothing recorded this month.')), redraw))) };
}

/** Every statement a card has had, newest first. */
export function statementsPage(redraw, id) {
  const c = model().cards.find((x) => x.id === id);
  if (!c) return gone('miles');
  const shown = c.statements.filter((s) => s.open || s.remainingCents > 0 || s.amountCents);
  return { title: 'Statements', back: `${home === 'accounts' ? 'account' : 'card'}/${encodeURIComponent(id)}`, tab: home, body: [
    h('p', { class: 'muted' }, `${c.name}. Tap an amount to enter what the bank billed.`), h('ul', { class: 'list' }, shown.map((s) => statementRow(c, s)))] };
}

function statementRow(c, s) {
  const ready = s.status === 'ready' || s.status === 'overdue';
  const note = s.remainingCents > 0 && s.paidCents > 0 ? `${money(s.remainingCents)} left to pay` : s.status === 'upcoming' ? `Pay on ${showDay(s.payDate)}` : s.open && s.paidCents > 0 ? 'Paid so far' : STATUS[s.status];
  return h('li', { class: 'item bill' },
    h('span', { class: 'grow' }, h('strong', { class: s.status === 'overdue' ? 'warn' : '' }, s.status === 'overdue' ? 'Overdue' : note),
      s.status === 'overdue' && s.paidCents > 0 && h('small', {}, note), billDates(s)),
    h('button', { type: 'button', class: 'link num', onclick: () => openStatement(c, s), 'aria-label': `${money(s.amountCents)}, edit billed amount` }, money(s.amountCents), h('small', {}, s.billedCents == null ? 'Estimated' : 'Billed')),
    s.remainingCents > 0 && button(ready ? 'Pay' : 'Pay early', () => openTxn(null, payPreset(c, s)), ready ? 'small primary' : 'small'));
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

/** Adds or edits a card. `from` is an account that turns into one. It keeps its id, so every entry comes with it. */
export function openCard(existing, from) {
  const type = from ? guessPreset(from.name) : PRESETS[0].id;
  const c = existing || { id: from?.id || newId(), name: from?.name || '', presetId: type, last4: '', statementDay: null, dueMode: 'days', dueValue: 25, openingOwedCents: from ? owedBefore(from, model().txns) : 0, openingDate: model().today, openingMiles: 0 };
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
  sheet({ title: existing ? 'Edit Card' : from ? 'Change to Credit Card' : 'Add Card',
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
      store.put('cards', { id: c.id, name: name.value.trim(), presetId: preset.value, last4: last4.value, statementDay, dueMode: mode.value, dueValue, payOn: payOn.value, payDay: payDayValue, payFromId: payFrom.value || null, openingOwedCents, openingDate: owedDate.value, openingMiles: Number(mText), rules: r }, ...(from ? ['accounts', { id: from.id, deleted: true }] : []));
      toast(existing ? 'Card updated' : from ? `${name.value.trim()} is now a credit card` : 'Card added');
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
