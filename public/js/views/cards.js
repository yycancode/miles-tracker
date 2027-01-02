import { h, icon, bar, cardArt, section, sheet, field, input, moneyInput, select, checks, button, empty, ask, attempt, toast } from '../ui.js';
import { model, store, newId } from '../model.js';
import { PRESETS, CATEGORIES, GROUPS, METHODS, presetById, presetRules, LAST_CHECKED } from '../presets.js';
import { money, count, parseCents, centsInput } from '../domain/money.js';
import { monthOf, showDate, showDay, isDate, quarterStart, nextQuarter } from '../domain/dates.js';
import { mpd, picksAt, changePicks } from '../domain/miles.js';
import { closeFor } from '../domain/cycles.js';
import { openTxn, payPreset } from './txn-form.js';
import { capBars, billDates, day, dueText, unpaid } from './bills.js';
import { effect, owedBefore } from '../domain/ledger.js';
import { guessPreset } from '../domain/import.js';
import { period, monthNav, swipe, totals, dayGroups, countSwitch, leftOutNote, worthTone } from './shared.js';

const STATUS = { open: 'In Progress', upcoming: 'Coming Up', ready: 'Ready to Pay', overdue: 'Overdue', paid: 'Paid' };

export function miles() {
  const m = model();
  const find = h(
    'div',
    { class: 'list' },
    h(
      'a',
      { class: 'item', href: '#finder' },
      h('span', { class: 'grow' }, h('strong', {}, 'Miles Finder'), h('small', {}, 'Extra miles from Pelago, Kris+, HeyMax and more')),
      icon('right')
    )
  );
  const earnMore = section('Earn More', null, find);
  if (!m.cards.length) return [empty('No cards yet. Add one to track its miles, caps and due dates.', button('Add Card', () => openCard(), 'primary')), earnMore];
  /** One card, with the cap that's closest to being used up. */
  const row = (c) => {
    const cap = c.caps.filter((x) => x.used > 0).sort((a, b) => b.used / b.limitCents - a.used / a.limitCents)[0];
    return h('li', {}, h('a', { class: 'item card-row', href: `#card/${encodeURIComponent(c.id)}` }, cardArt(presetById(c.presetId), 'mid'),
      h('span', { class: 'grow' }, h('strong', {}, c.name), h('small', {}, `${money(c.owed)} owed`)), h('span', { class: 'right num' }, count(c.miles), h('small', {}, 'est. miles')),
      cap && h(
        'span',
        { class: 'cap-line' },
        h('small', { class: 'between' }, h('span', {}, cap.name), h('span', { class: 'num' }, cap.left ? `${money(cap.left)} left` : 'Cap used')),
        bar(cap.limitCents ? cap.used / cap.limitCents : 1, `${c.name}, ${cap.name} cap used`, cap.left ? '' : 'full')
      )));
  };
  return [h('div', { class: 'lead' }, h('p', { class: 'muted' }, 'Estimated Miles'), h('p', { class: 'figure num' }, count(m.cards.reduce((n, c) => n + c.miles, 0)))),
    section('Cards', null, h('ul', { class: 'list' }, m.cards.map(row)), h('div', { class: 'toolbar' }, button('Add Card', () => openCard()))), earnMore];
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
  const bills = unpaid(c); const next = bills[0]; const billed = bills.reduce((n, s) => n + s.remainingCents, 0); const open = c.statements.find((s) => s.open);
  const go = (text, onclick, detail) => h(
    'li',
    {},
    h(
      'button',
      { type: 'button', class: 'item slim', onclick },
      h('span', { class: 'grow' }, h('strong', {}, text), detail && h('small', {}, detail)),
      icon('right')
    )
  );
  return { title: c.name, headed: true, back, actions: [button('Edit', () => openCard(c), 'quiet')], body: [
    h(
      'div',
      { class: 'card-top' },
      cardArt(presetById(c.presetId), 'big'),
      h('div', {}, h('h2', {}, c.name), h('p', {}, `Est. ${count(c.miles)} miles`, c.last4 && h('small', {}, `Ending ${c.last4}`)))
    ),
    h('section', {}, h('div', { class: 'due' }, next ? [
      h(
        'div',
        {},
        h('h2', {}, `Bill Due ${day(next.dueDate)}`),
        h('p', { class: next.status === 'overdue' ? 'warn' : 'muted' }, dueText(next, m.today).split(', ')[1].replace(/^./, (x) => x.toUpperCase()))
      ),
      button('Mark as Paid', () => openTxn(null, payPreset(c, next)), 'primary')
    ]
      : h('div', {}, h('h2', {}, 'No Bill to Pay'), open && h('p', { class: 'muted' }, `Next statement ${day(open.closeDate)}`))),
    totals(
      [
        ['This Bill', next?.remainingCents || 0],
        ...(bills.length > 1 ? [['Other Bills', billed - next.remainingCents]] : []),
        ['Not Billed Yet', c.owed - billed],
        ['Total Owed', c.owed, worthTone(c, -c.owed)]
      ],
      'sum-up'
    ),
    leftOutNote(c),
    h('ul', { class: 'list' }, next && go(
      next.billedCents == null ? 'Enter Billed Amount' : 'Change Billed Amount',
      () => openStatement(c, next),
      next.billedCents == null && 'This bill is estimated from your entries'
    ),
      h('li', {}, h('a', { class: 'item slim', href: `#statements/${encodeURIComponent(id)}` }, h('span', { class: 'grow' }, h('strong', {}, 'All Statements')), icon('right'))))),
    bonusLine(c, m),
    c.caps.length > 0 && section(
      'Bonus Caps',
      null,
      h('div', { class: 'list' }, capBars(c)),
      h(
        'p',
        { class: 'hint inset' },
        c.rules.capPeriod === 'statement' ? `Caps reset after ${showDay(closeFor(m.today, c.statementDay))}.` : 'Caps reset on the 1st of the month.'
      )
    ),
    swipe(h('div', { class: 'ledger section' }, monthNav(redraw), totals([['Payments & Refunds', sum((n) => n > 0), 'in'], ['Purchases', sum((n) => n < 0), 'out']], 'tall'),
      list.length ? dayGroups(list, m, { forId: id }) : h('p', { class: 'muted section' }, 'Nothing recorded this month.')), redraw)] };
}

/** Every statement a card has had, newest first. */
export function statementsPage(redraw, id) {
  const c = model().cards.find((x) => x.id === id);
  if (!c) return gone('miles');
  const shown = c.statements.filter((s) => s.open || s.remainingCents > 0 || s.amountCents);
  return { title: 'Statements', back: `${home === 'accounts' ? 'account' : 'card'}/${encodeURIComponent(id)}`, backName: c.name, tab: home, body: [
    h('p', { class: 'muted' }, 'Tap an amount to enter what the bank billed.'), h('ul', { class: 'list' }, shown.map((s) => statementRow(c, s)))] };
}

const groupNames = (ids) => ids.map((g) => GROUPS[g]?.[0]).filter(Boolean).join(' and ');
/** The line for cards where you choose what earns the bonus: the bank's own choices, or any types on a card you've set up yourself. */
const NONE = 'None chosen yet. Tap to choose, so miles are right.';
function bonusLine(c, m) {
  const own = c.presetId === 'custom' && c.rules.bonuses[0];
  if (!c.rules.choose && !own) return null;
  const line = (value, detail, onclick) => h(
    'ul',
    { class: 'list' },
    h(
      'li',
      {},
      h(
        'button',
        { type: 'button', class: 'item', onclick },
        h(
          'span',
          { class: 'grow' },
          h('strong', {}, 'Bonus Categories'),
          h('small', { class: value === NONE ? 'warn' : '' }, value),
          detail && h('small', {}, detail)
        ),
        icon('right')
      )
    )
  );
  if (own) return line(own.categories === '*' ? 'Everything' : CATEGORIES.filter((x) => own.categories.includes(x.id)).map((x) => x.name).join(', ') || NONE, null, () => openOwnBonus(c));
  const next = (c.picks || []).find((p) => p.from > m.today);
  return line(groupNames(picksAt(c.picks, m.today)) || NONE, next && `${groupNames(next.groups)} from ${showDate(next.from)}`, () => openPicks(c));
}
/** One list for each category the bank lets you choose. */
function pickers(count, groups) {
  const els = Array.from({ length: count }, (_, i) => select([['', 'Choose'], ...Object.entries(GROUPS).map(([k, [name]]) => [k, name])], groups[i] || ''));
  return { fields: els.map((el, i) => field(count > 1 ? `Bonus Category ${i + 1}` : 'Bonus Category', el)),
    read: () => { const v = els.map((el) => el.value).filter(Boolean); return new Set(v).size < v.length ? 'Choose two different bonus categories.' : v; } };
}
function openPicks(c) {
  const { today } = model(); const first = !c.picks?.length; const latest = c.picks?.at(-1)?.groups || [];
  const p = pickers(c.rules.choose, latest);
  const starts = select([[nextQuarter(today), `Next Quarter, ${showDate(nextQuarter(today))}`], [quarterStart(today), 'This Quarter, to Fix a Mistake']], nextQuarter(today));
  sheet({ title: 'Bonus Categories', body: [
    p.fields,
    !first && field('Starts', starts),
    h(
      'p',
      { class: 'hint' },
      first ? 'This is used for everything on the card until you change it.' : 'The bank lets you change this each quarter. Miles from before then stay the same.'
    ),
    h('p', { class: 'hint' }, 'Choose the same ones with the bank, as this app can’t do that for you.')
  ],
    onSave() {
      const groups = p.read(); if (typeof groups === 'string') return groups;
      if (!groups.length) return 'Choose at least one category.';
      const { picks } = c; const { statements, earned, owed, caps, miles, ...saved } = c;
      store.put('cards', { ...saved, picks: changePicks(picks, groups, first ? quarterStart(today) : starts.value) });
      toast('Bonus categories updated');
    } });
}
function openOwnBonus(c) {
  const b = c.rules.bonuses[0]; const all = CATEGORIES.map((x) => [x.id, x.name]);
  const box = checks(all, b.categories === '*' ? all.map(([id]) => id) : b.categories);
  sheet({ title: 'Bonus Categories', body: [h('p', { class: 'hint' }, 'Tick the types of spending that earn this card’s bonus rate. This also updates miles already recorded.'), box.el],
    onSave() {
      const { statements, earned, owed, caps, miles, ...saved } = c;
      store.put('cards', { ...saved, rules: { ...c.rules, bonuses: c.rules.bonuses.map((x, i) => (i ? x : { ...x, categories: box.get(), except: [] })) } });
      toast('Bonus categories updated');
    } });
}

function statementRow(c, s) {
  const ready = s.status === 'ready' || s.status === 'overdue';
  const note = s.remainingCents > 0 && s.paidCents > 0 ? `${money(s.remainingCents)} left to pay` : s.status === 'upcoming' ? `Pay on ${showDay(s.payDate)}` : s.open && s.paidCents > 0 ? 'Paid So Far' : STATUS[s.status];
  return h('li', { class: 'item bill' },
    h('span', { class: 'grow' }, h('strong', { class: s.status === 'overdue' ? 'warn' : '' }, s.status === 'overdue' ? 'Overdue' : note),
      s.status === 'overdue' && s.paidCents > 0 && h('small', {}, note), billDates(s)),
    h(
      'button',
      { type: 'button', class: 'link num', onclick: () => openStatement(c, s), 'aria-label': `${money(s.amountCents)}, edit billed amount` },
      money(s.amountCents),
      h('small', {}, s.billedCents == null ? 'Estimated' : 'Billed')
    ),
    s.remainingCents > 0 && button(ready ? 'Pay' : 'Pay Early', () => openTxn(null, payPreset(c, s)), ready ? 'small primary' : 'small'));
}

function openStatement(c, s) {
  const billed = moneyInput({ value: centsInput(s.billedCents), placeholder: (s.estimatedCents / 100).toFixed(2) });
  sheet({ title: `Statement, ${showDate(s.closeDate)}`,
    body: [h('p', {}, `Your entries from ${showDate(s.startDate)} to ${showDate(s.closeDate)} add up to ${money(s.estimatedCents)}.`),
      field('Amount on the Bank’s Statement', billed, 'New charges for this statement period only, not balances from earlier statements. Leave blank to use the estimate.')],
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
  const c = existing || {
    id: from?.id || newId(),
    name: from?.name || '',
    presetId: type,
    last4: '',
    statementDay: null,
    dueMode: 'days',
    dueValue: 25,
    openingOwedCents: from ? owedBefore(from, model().txns) : 0,
    openingDate: model().today,
    openingMiles: 0
  };
  let editor;
  const rulesBox = h('div');
  const drawRules = (id, rules) => { editor = rulesEditor(id, rules); rulesBox.replaceChildren(editor.el); };
  const name = input({ value: c.name || PRESETS[0].name, maxlength: 60 });
  const preset = select(PRESETS.map((p) => [p.id, p.name]), c.presetId, { onchange: () => {
    if (PRESETS.some((p) => p.name === name.value) || !name.value) name.value = presetById(preset.value).name;
    drawRules(preset.value, presetRules(preset.value)); drawPicks();
  } });
  // A new card asks for its first choice here. Later changes have a start date, so they're made from the card's page.
  const picksBox = h('div', { class: 'stack' }); let picks = null;
  const drawPicks = () => {
    const count = presetRules(preset.value).choose;
    picks = count && (!existing || existing.presetId !== preset.value) ? pickers(count, []) : null;
    picksBox.replaceChildren(...(picks?.fields || []));
    picksBox.hidden = !picks;
  };
  drawPicks();
  drawRules(c.presetId, c.rules || presetRules(c.presetId));
  const last4 = input({ inputmode: 'numeric', maxlength: 4, value: c.last4 || '', placeholder: 'Optional' });
  const day = input({ inputmode: 'numeric', maxlength: 2, value: c.statementDay ?? '' });
  const mode = select([['days', 'After Statement'], ['fixed', 'On a Fixed Day']], c.dueMode, { onchange: () => labelDue() });
  const due = input({ inputmode: 'numeric', maxlength: 2, value: c.dueValue });
  const dueField = field('', due);
  const labelDue = () => { dueField.querySelector('label').textContent = mode.value === 'days' ? 'Number of Days' : 'Day of Month'; };
  labelDue();
  const payOn = select([['due', 'Payment Due Date'], ['statement', 'Statement Date'], ['custom', 'Another Day']], c.payOn || 'due', { onchange: () => showPayDay() });
  const payDay = input({ inputmode: 'numeric', maxlength: 2, value: c.payDay ?? '' });
  const payDayField = field('Day of Month', payDay);
  const showPayDay = () => { payDayField.hidden = payOn.value !== 'custom'; };
  showPayDay();
  const accounts = model().accounts;
  const payFrom = select([['', 'Choose Each Time'], ...accounts.map((a) => [a.id, a.name])], accounts.some((a) => a.id === c.payFromId) ? c.payFromId : '');
  const owed = moneyInput({ value: c.openingOwedCents ? centsInput(c.openingOwedCents) : '' });
  const owedDate = input({ type: 'date', value: c.openingDate });
  const miles = input({ inputmode: 'numeric', value: c.openingMiles || '' });
  const counts = countSwitch(existing || from);
  sheet({ title: existing ? 'Edit Card' : from ? 'Change to Credit Card' : 'Add Card',
    body: [field('Card Type', preset), h('div', { class: 'cols' }, field('Name', name), field('Last 4 Digits', last4)), picksBox,
      existing?.rules.choose && h('p', { class: 'hint' }, 'To change your bonus categories, tap Bonus Categories on the card’s page.'),
      field('Statement Day', day, 'The day of the month your statement closes, 1 to 31.'),
      h('div', { class: 'cols' }, field('Payment Due', mode), dueField),
      h('div', { class: 'cols' }, field('Pay On', payOn), payDayField),
      h('p', { class: 'hint' }, 'The bill shows on Transactions from this day, or a week before it’s due. You confirm each payment, and can always pay early.'),
      accounts.length > 0 && field('Usually Pay From', payFrom),
      counts.el,
      h('h3', {}, 'Starting Point'),
      h('div', { class: 'cols' }, field('Already Owed', owed), field('As Of', owedDate)),
      h('p', { class: 'hint' }, 'The amount goes on the statement that covers this date. For a bill you’ve already received, use a date within that bill’s period.'),
      field('Miles You Already Have', miles, 'Convert points to miles first.'), rulesBox],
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
      const groups = picks ? picks.read() : []; if (typeof groups === 'string') return groups;
      if (picks && !groups.length) return 'Choose your bonus category. Miles depend on it.';
      const chosen = picks ? (groups.length ? [{ from: quarterStart(model().today), groups }] : null) : r.choose ? existing?.picks : null;
      store.put(
        'cards',
        {
          id: c.id,
          name: name.value.trim(),
          presetId: preset.value,
          last4: last4.value,
          statementDay,
          dueMode: mode.value,
          dueValue,
          payOn: payOn.value,
          payDay: payDayValue,
          payFromId: payFrom.value || null,
          openingOwedCents,
          openingDate: owedDate.value,
          openingMiles: Number(mText),
          rules: r,
          ...(chosen && { picks: chosen }),
          ...(counts.off() && { uncounted: true }),
          ...(existing?.order != null && { order: existing.order })
        },
        ...(from ? ['accounts', { id: from.id, deleted: true }] : [])
      );
      toast(existing ? 'Card updated' : from ? `${name.value.trim()} is now a credit card` : 'Card added');
    },
    onDelete: existing && (async () => await ask(
      `Delete ${c.name}?`,
      'Its miles, caps and statements disappear. Its expenses stay in your history and budget.',
      'Delete Card'
    ) && attempt(() => store.remove('cards', c.id))),
    deleteLabel: 'Delete Card' });
}

function rulesEditor(presetId, rules) {
  const p = presetById(presetId);
  const r = structuredClone(rules);
  const numIn = (v) => input({ inputmode: 'decimal', value: String(v), oninput: () => show() });
  const local = numIn(r.base.local); const foreign = numIn(r.base.foreign);
  const pts = numIn(r.ratio.points); const mi = numIn(r.ratio.miles);
  const period = select([['calendar', 'Each Calendar Month'], ['statement', 'Each Statement']], r.capPeriod);
  const basis = select([['post', 'Posting Date'], ['txn', 'Transaction Date']], r.capDate);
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
  const el = h('section', {}, h('h3', {}, 'Miles Rules'), summary,
    p.notes.length > 0 && h('ul', { class: 'notes' }, p.notes.map((n) => h('li', {}, n))),
    p.sources.length > 0 && h(
      'p',
      { class: 'hint' },
      `From these pages, checked on ${showDate(LAST_CHECKED)}. Banks change terms, so check yours too. `,
      p.sources.map((s, i) => [i > 0 && ', ', h('a', { href: s, target: '_blank', rel: 'noreferrer' }, new URL(s).hostname)])
    ),
    h('details', { open: presetId === 'custom' }, h('summary', {}, 'Edit Rules'),
      h('p', { class: 'hint' }, `Rates are in ${r.pointName} per S$1.`),
      h('div', { class: 'cols' }, field('Base Rate, Local', local), field('Base Rate, Foreign', foreign)),
      h('div', { class: 'cols' }, field('Points', pts), field('Convert to This Many Miles', mi)),
      caps.length > 0 && h('div', { class: 'cols' }, field('Caps Reset', period), field('Caps Go By', basis)),
      caps.map(({ c, el: x }) => field(`${c.name} Cap`, x)),
      bonuses.map((b) => h(
        'fieldset',
        {},
        h('legend', {}, `Bonus: ${b.b.name}`),
        field('Rate', b.rate),
        b.b.slot == null && [h('p', { class: 'label' }, 'Ways of Paying'), b.methods.el, h('p', { class: 'label' }, 'Categories'), b.cats.el]
      )),
      h('fieldset', {}, h('legend', {}, 'Earns Nothing'), none.el)));
  return { el, read() {
    const all = [local, foreign, pts, mi, ...bonuses.map((b) => b.rate)].map(value);
    if (all.some(Number.isNaN)) return 'Enter every miles rate as a number, such as 0.4.';
    if (!value(pts) || !value(mi)) return 'The points conversion can’t be zero.';
    const limits = caps.map((c) => parseCents(c.el.value)); if (limits.includes(null)) return 'Enter each cap as an amount, such as 600.';
    r.base = { local: value(local), foreign: value(foreign) }; r.ratio = { points: value(pts), miles: value(mi) };
    r.capPeriod = period.value; r.capDate = basis.value; r.excluded = none.get();
    r.caps = caps.map(({ c }, i) => ({ ...c, limitCents: limits[i] }));
    r.bonuses = bonuses.map(({ b, rate, methods, cats: k }) => ({ ...b, rate: value(rate), ...(b.slot == null && { methods: methods.get(), categories: k.get(), except: [] }) }));
    return r;
  } };
}
