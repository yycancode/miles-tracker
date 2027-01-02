import { h, icon, tile, sheet, field, nextId, input, select, radios, toast, ask, attempt, button, oneStop, usingKeys } from '../ui.js';
import { model, store, newId, addDueEntries } from '../model.js';
import { METHODS } from '../presets.js';
import { categoryLook } from '../icons.js';
import { previewMiles, wholeMiles } from '../domain/miles.js';
import { centsInput, count, money } from '../domain/money.js';
import { calcCents, isSum, pressKey, tidySum } from '../domain/calc.js';
import { suggestMerchants } from '../domain/ledger.js';
import { EVERY, nextRepeat, repeatOf, repeatTxnId } from '../domain/repeats.js';
import { isDate, addDays, showDate } from '../domain/dates.js';
import { friendsPart, shareOut } from '../domain/split.js';
import { openSplit } from './split.js';
import { openAccount } from './accounts.js';
import { day } from './bills.js';
import { face } from './shared.js';
import { openCategory, openFavourites } from './manage.js';

const TYPES = [['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer'], ['refund', 'Refund']];
const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '.', '0', 'erase', '+'];
const WORDS = { '÷': 'Divide', '×': 'Multiply', '−': 'Subtract', '+': 'Add', '.': 'Decimal point', erase: 'Erase last' };
const TEMPLATE_KEYS = ['type', 'amountCents', 'accountId', 'toId', 'merchant', 'note', 'category', 'method', 'foreign', 'milesMode', 'milesExact', 'split', 'bankId', 'milesType'];
const templateOf = (rec) => Object.fromEntries(TEMPLATE_KEYS.filter((k) => rec[k] != null).map((k) => [k, rec[k]]));

const NO_AMOUNT = 'Enter an amount, such as 12.50.'; const ODD_AMOUNT = 'Check the amount. Try 12.50 or 10+2.50.';
const NO_REPEAT = 'This can’t repeat, because an account or friend in it can’t be used any more.'; const NO_DATE = 'Choose a date.'; const EARLY_POST = 'The posting date can’t be before the purchase date.'; const ODD_MILES = 'Enter the miles as a whole number.';
/** A long name that lists two things goes by the first on a tile. Screen readers hear it in full. */
const tileName = (name) => (name.length > 20 && name.includes(' & ') ? name.split(' & ')[0] : name);
/** A card's name without the network, which its picture shows, as long as that still tells it from the others. */
const cardName = (name, all) => { const cut = (x) => x.replace(/ (Visa|Mastercard|Amex|American Express)$/i, ''); return all.filter((x) => cut(x) === cut(name)).length > 1 ? name : cut(name); };
const SHORT = { tap: 'Tap', online: 'Online', card: 'Card', inapp: 'In-App' };

/** Add or edit an entry, all on one page. `preset` pre-fills a new one, such as a favourite or statement payment. `undone` is what a cancelled form held. */
export function openTxn(existing, preset = {}, undone = null) {
  let m = model();
  if (!existing && !m.accounts.length && !m.cards.length) { toast('Add a card or an account first.', { label: 'Add Account', run: () => openAccount() }); return; }
  const last = store.meta;
  // An entry the phone closed halfway comes back the next time you add one.
  const draft0 = undone || (!existing && !Object.keys(preset).length ? store.draft : null);
  const isAccount = (id) => m.accounts.some((a) => a.id === id);
  const person = (id) => model().people.find((p) => p.id === id);
  const debit = (id) => m.debits.find((d) => d.id === id);
  const known = (id) => isAccount(id) || !!debit(id) || !!person(id) || m.cards.some((c) => c.id === id);
  const t = {
    id: newId(), type: 'expense', amountCents: null, date: m.today, postDate: null, merchant: '', note: '',
    method: last.method || 'tap', foreign: false, milesMode: 'auto', milesExact: null,
    accountId: known(last.accountId) ? last.accountId : (m.cards[0] || m.accounts[0])?.id,
    toId: null, statementId: null, createdAt: Date.now(), ...preset, ...existing, ...draft0?.entry,
  };
  if (t.type === 'adjustment') return openAdjustment(t);
  // An old entry may use an account that's been deleted. It stays as it was unless you change it.
  const original = (key, id) => !!existing && !!id && t.type === existing.type && id === existing[key];
  const usable = (key, id) => (known(id) && !(debit(id) && (key === 'toId' || !spend()))) || original(key, id);
  // A new entry made from a favourite can only be split with friends you still have.
  if (!existing && t.split) { const people = t.split.people.filter((p) => person(p.id)); t.split = people.length ? { ...t.split, people } : null; }
  const spend = () => t.type === 'expense' || t.type === 'refund';
  // Each type remembers its own choices while you switch between them.
  const cat = { expense: spend() && m.book.get(t.category) ? t.category : null, income: t.type === 'income' && m.book.get(t.category) ? t.category : null };
  const payer = {
    spend: t.accountId,
    own: isAccount(t.accountId) || (t.type === 'transfer' && known(t.accountId) && !debit(t.accountId)) || (!spend() && original('accountId', t.accountId)) ? t.accountId : m.accounts[0]?.id
  };
  let chaseDays = draft0?.chaseDays ?? null;
  let details = false;
  // What you chose yourself, which a suggested merchant leaves alone. A favourite's choices count too.
  const given = { ...preset, ...draft0?.entry }; const chose = { category: !!given.category, payer: !!given.accountId, method: !!given.method, ...draft0?.chose };
  if (draft0) { Object.assign(cat, { expense: m.book.get(draft0.cat.expense) ? draft0.cat.expense : null, income: m.book.get(draft0.cat.income) ? draft0.cat.income : null }); if (known(draft0.payer.spend)) payer.spend = draft0.payer.spend; if (known(draft0.payer.own)) payer.own = draft0.payer.own; }

  const amount = input({ class: 'amount', inputmode: 'none', placeholder: '0.00', value: draft0?.amount ?? centsInput(t.amountCents), 'aria-label': 'Amount in Singapore dollars', oninput: () => refresh(),
    // Enter finishes a sum and moves on, rather than saving a half-filled entry.
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); settle(); refresh(); top.querySelector('[tabindex="0"]')?.focus(); } } });
  amount.id = nextId();
  // What's wrong with the amount is said beside it, where nothing has to move to make room.
  const problem = h('p', { class: 'error', role: 'alert', id: nextId() }); amount.setAttribute('aria-describedby', problem.id);
  // Keys on the page change the amount without a screen reader noticing, so each one is read out.
  const heard = h('span', { class: 'sr', 'aria-live': 'polite' });
  const sum = h('output', { class: 'sum num muted' }); const share = h('span', { class: 'share num muted' });
  const suggestions = h('div', { class: 'chips' });
  const merchant = input({ value: t.merchant || '', maxlength: 100, oninput: () => { suggest(); refresh(); } });
  const date = input({ type: 'date', value: t.date, onchange: () => { reorder(); refresh(); } });
  const dayChip = (text, by) => h('button', { type: 'button', class: 'chip', 'data-by': by, onclick: () => { date.value = addDays(m.today, by); refresh(); touched(); } }, text);
  const days = h('div', { class: 'chips' }, dayChip('Today', 0), dayChip('Yesterday', -1));
  const post = input({ type: 'date', value: t.postDate || '', onchange: () => refresh() });
  const note = input({ value: t.note || '', maxlength: 300 });
  const exact = input({ inputmode: 'numeric', value: t.milesExact ?? '' });
  // What's wrong with a box is said under it.
  const notes = new Map();
  const checked = (label, control, hint) => {
    const el = field(label, control, hint); if (!notes.has(control)) notes.set(control, h('p', { class: 'error', role: 'alert', id: nextId() }));
    control.setAttribute('aria-describedby', `${hint ? `${control.id}-h ` : ''}${notes.get(control).id}`); el.append(notes.get(control)); return el;
  };
  const exactField = checked('Miles Earned', exact);
  // A saved entry may already belong to a repeat.
  const linked = existing && repeatOf(m.repeats, existing.id);
  const repeat = select([['', 'Doesn’t Repeat'], ...EVERY], linked?.every || '');
  const repeatField = checked('Repeat', repeat, ' ');
  const BOXES = { [NO_DATE]: date, [EARLY_POST]: post, [ODD_MILES]: exact, [NO_REPEAT]: repeat };
  /** A repeat for a saved entry. It starts after today, so nothing you've already entered is added again. */
  const schedule = () => ({ every: repeat.value, start: date.value, after: date.value > m.today ? date.value : m.today });
  const nextOn = (rep) => showDate(nextRepeat(rep, m.today));
  function explainRepeat() {
    const every = repeat.value; const fixed = t.statementId && every ? ' Later payments use this same amount, whatever the bill is.' : '';
    repeatField.querySelector('.hint').textContent = (!existing ? 'Later entries are added for you when you open the app.'
      : linked && !every ? 'Later entries stop. The ones already added stay.'
        : linked?.every === every ? `Next on ${nextOn(linked)}. To change the amount of later ones, go to More, then Repeating Entries.`
          : every && isDate(date.value) ? `The next one is added on ${nextOn(schedule())}.` : 'Choose how often to add this again.') + fixed;
  }
  const top = h('div', {}); const quick = h('div', { class: 'quick' }); const more = h('div', { class: 'details stack', hidden: true });
  const splitButton = h('button', { type: 'button', class: 'chip split-button', onclick: () => editSplit() });
  const detailsButton = h('button', { type: 'button', class: 'chip details-button', 'aria-expanded': 'false', onclick: () => showDetails(!details) });
  const methodButton = h('button', { type: 'button', class: 'chip method-button', 'aria-expanded': 'false', onclick: () => showPad('method') });
  const key = (k) => h(
    'button',
    {
      type: 'button',
      class: `key ${WORDS[k] && k !== '.' ? 'op' : ''}`,
      'aria-label': WORDS[k],
      // A real keyboard types the amount itself, so Tab skips these.
      tabindex: -1,
      onclick: () => {
        amount.value = k === 'erase' ? amount.value.slice(0, -1) : pressKey(amount.value, k);
        refresh(); touched(); heard.textContent = amount.value || 'No amount';
      }
    },
    k === 'erase' ? icon('erase') : k
  );
  const keypad = h('div', { class: 'keypad' }, KEYS.map(key));
  // These open over the keypad, so the cards stay in view and nothing moves.
  const pads = { method: h('div', { class: 'pad', hidden: true }), categories: h('div', { class: 'pad', hidden: true }) };
  let pad = null;
  const dock = h('div', { class: 'dock' }, keypad, pads.method, pads.categories);
  /** Shows one of the choices in the keypad's place, or the keypad again. */
  function showPad(name) {
    const was = pad; pad = pad === name ? null : name;
    drawPads(); draw(false);
    if (usingKeys() && pad) pads[pad].querySelector(':checked, [tabindex="0"]')?.focus();
    else if (was && !pad) (was === 'method' ? methodButton : top.querySelector('.all-key'))?.focus({ preventScroll: true });
  }
  const padHead = (text) => h('div', { class: 'between' }, h('h3', {}, text), button('Done', () => showPad(null), 'small'));
  function drawPads() {
    const list = pad === 'categories' ? m.book.top(kind()) : []; const root = cat[kind()] && m.book.root(cat[kind()]);
    pads.categories.replaceChildren(...(list.length ? [padHead('All Categories'), oneStop(h('div', { class: 'all-categories', role: 'group', 'aria-label': 'All Categories' },
      list.map((c) => categoryKey(c, root === c.id, () => { reveal = 'category'; pickCategory(c.id); showPad(null); }, tileName(c.name))), newKey()))] : []));
    for (const [name, el] of Object.entries(pads)) el.hidden = name !== pad;
    keypad.classList.toggle('away', !!pad); keypad.inert = !!pad;
    methodButton.setAttribute('aria-expanded', String(pad === 'method'));
  }
  /** Notes that something was entered, and keeps it in case the phone closes the app. */
  const touched = () => {
    ref?.touched(); ref?.calm(); problem.textContent = ''; amount.removeAttribute('aria-invalid');
    for (const [el, p] of notes) { p.textContent = ''; el.removeAttribute('aria-invalid'); }
    explainRepeat();
    held = {
      id: t.id, entry: { ...t, category: cat[kind()], accountId: spend() ? payer.spend : payer.own, date: date.value || t.date, postDate: post.value || null, merchant: merchant.value, note: note.value, milesExact: exact.value || null },
      amount: amount.value, repeat: repeat.value, cat, payer, chose, chaseDays
    };
    if (!existing && !t.statementId) store.keepDraft(held);
  };
  let held = null;
  /** The draft goes once its form closes, whether it was saved or not. */
  const forget = () => { if (store.draft?.id === t.id) store.keepDraft(null); };
  // How often each category is used, so the usual ones come first. Counted once, so nothing moves while you're choosing.
  const used = new Map(); for (const x of m.txns) if (x.category) { const root = m.book.root(x.category); used.set(root, (used.get(root) || 0) + 1); }

  const cents = () => calcCents(tidySum(amount.value));
  const settle = () => { if (isSum(amount.value) && cents() != null) amount.value = centsInput(cents()); };
  const kind = () => (t.type === 'income' ? 'income' : 'expense');
  const draft = () => ({
    ...t,
    history: false,
    category: cat.expense || 'other',
    milesType: cat.expense ? m.book.milesType(cat.expense) : t.milesType || 'other',
    amountCents: Math.max(0, cents() || 0),
    date: isDate(date.value) ? date.value : t.date,
    postDate: isDate(post.value) ? post.value : null
  });
  const earning = (c, d) => { if (t.milesMode === 'exact' || t.history) return { miles: 0 }; const e = previewMiles(c, m.txns, d); return { ...e, miles: Math.abs(wholeMiles(e.miles)) }; };
  const milesOn = (c, d) => earning(c, d).miles;
  /** Cards that earn the most come first. The order changes with the category or way of paying, but not while typing. */
  let order = [];
  const reorder = () => {
    const d = draft(); if (!d.amountCents) d.amountCents = 10000;
    order = t.type === 'expense' ? m.cards.map((c) => [c, milesOn(c, d)]).sort((a, b) => b[1] - a[1]).map(([c]) => c) : m.cards;
  };

  /** One way of paying: its picture, its name, and for a card what it would earn. */
  const option = (id, name, chosen, pick) => h(
    'button',
    { type: 'button', class: 'pay', 'data-id': id, 'aria-pressed': String(chosen), 'aria-label': name, 'data-name': name, onclick: () => { pick(id); draw(); touched(); } },
    h('span', { class: 'pic' }, face(id, m, 'strip'), h('span', { class: 'flag', hidden: true })),
    h('span', { class: 'who' }, cardName(name, m.cards.map((c) => c.name))),
    spend() && m.cards.some((c) => c.id === id) && h('span', { class: 'earns' })
  );
  /** A row of them. An account that's been deleted still shows on the entry that used it. */
  const options = (label, list, chosen, pick, key) => oneStop(h('div', { class: 'strip-row', role: 'group', 'aria-label': label, 'data-strip': key },
    [
      ...(chosen && !list.some((x) => x.id === chosen) && usable(key === 'to' ? 'toId' : 'accountId', chosen) ? [{ id: chosen, name: m.name(chosen) }] : []),
      ...list
    ].map((x) => option(x.id, x.name, x.id === chosen, pick))));
  const people = () => model().people;

  /** Set to bring the chosen one in a strip into view when it's next drawn. */
  let reveal = null;
  const pickCategory = (id) => { cat[kind()] = id; chose.category = !!id; reorder(); draw(); touched(); };
  const categoryKey = (c, on, pick, text = c.name) => h('button', { type: 'button', class: 'cat-key', 'aria-pressed': String(on), 'aria-label': c.name, onclick: pick }, tile(categoryLook(c.id, m.book)), h('span', {}, text));
  const newKey = () => h('button', { type: 'button', class: 'cat-key', 'aria-label': 'New Category', onclick: addCategory }, h('span', { class: 'tile' }, icon('plus')), h('span', {}, 'New'));
  function categories() {
    const chosen = cat[kind()]; const root = chosen && m.book.root(chosen); const subs = root ? m.book.children(root) : [];
    const list = m.book.top(kind()); const shown = root && !list.some((c) => c.id === root) ? [m.book.get(root), ...list] : list;
    const chip = (id, name) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(chosen === id), onclick: () => pickCategory(id) }, name);
    return [h('div', { class: 'cats' }, oneStop(h('div', { class: 'strip-row', role: 'group', 'aria-label': 'Category', 'data-strip': 'category' }, [...shown].sort((a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0)).map((c) =>
      // Tapping the chosen one again takes it off.
      categoryKey(c, root === c.id, () => pickCategory(chosen === c.id ? null : c.id))), newKey())),
    // Only needed when some are out of sight.
    list.length > 4 && h('button', { type: 'button', class: 'all-key', 'aria-label': 'All Categories', 'aria-expanded': String(pad === 'categories'), onclick: () => showPad('categories') }, 'All')),
    subs.length > 0 && oneStop(h(
      'div',
      { class: 'strip-row subs', role: 'group', 'aria-label': 'Subcategory', 'data-strip': 'subs' },
      chip(root, `All ${m.book.name(root)}`),
      subs.map((c) => chip(c.id, c.name))
    ))];
  }
  const LABEL = { expense: 'Pay With', refund: 'Refund To', income: 'Paid Into', transfer: 'From' };
  const heading = (text, ...side) => h('div', { class: 'pay-head' }, h('h3', {}, text), side);

  /** Draws everything that depends on the type, category or account. What's typed stays in its boxes. */
  function draw(all = true) {
    if (t.type === 'income' && !isAccount(payer.own) && !original('accountId', payer.own)) payer.own = m.accounts[0]?.id;
    if (t.type === 'transfer' && !usable('toId', t.toId)) { const to = [...m.cards, ...m.accounts, ...people()].filter((a) => a.id !== payer.own); t.toId = to.length === 1 ? to[0].id : null; }
    const places = Object.fromEntries([...top.querySelectorAll('[data-strip]')].map((x) => [x.dataset.strip, x.scrollLeft]));
    const at = document.activeElement?.closest?.('.strip-row') && [document.activeElement.parentElement.dataset.strip, document.activeElement.textContent, document.activeElement.dataset.id];
    const able = spend() || m.accounts.length;
    top.replaceChildren(...[t.history && h('p', { class: 'hint' }, 'Imported history. It counts in stats and budgets, but not in balances, bills or miles.'),
      !able ? h('p', { class: 'hint' }, 'Add a bank, cash or e-wallet account first.')
        : [t.type !== 'transfer' && categories(), heading(LABEL[t.type], h('span', { class: 'side' })),
          spend() ? options(LABEL[t.type], [...order, ...m.debits, ...m.accounts, ...people()], payer.spend, (id) => { payer.spend = id; chose.payer = true; }, 'pay')
            : options(LABEL[t.type], [...m.accounts, ...(t.type === 'transfer' ? people() : [])], payer.own, (id) => { payer.own = id; }, 'pay'),
          t.type === 'transfer' && [
            heading('To', h('span', { class: 'side-to' })),
            options('To', [...m.cards, ...m.accounts, ...people()], t.toId, (id) => { if (id !== t.toId) t.statementId = null; t.toId = id; }, 'to')
          ]]].flat(Infinity).filter(Boolean));
    for (const x of top.querySelectorAll('[data-strip]')) {
      const key = x.dataset.strip; const opening = !(key in places) || reveal === key; x.scrollLeft = places[key] ?? 0;
      // The chosen one is brought into view when the page opens.
      const on = x.querySelector('[aria-pressed=true]'); if (on && opening && on.offsetLeft + on.offsetWidth > x.clientWidth) x.scrollLeft = on.offsetLeft - (x.clientWidth - on.offsetWidth) / 2;
      if (at?.[0] === key) [...x.children].find((b) => (at[2] ? b.dataset.id === at[2] : b.textContent === at[1]))?.focus({ preventScroll: true });
    }
    reveal = null;
    merchant.placeholder = t.type === 'income' ? 'Paid By' : 'Merchant'; merchant.setAttribute('aria-label', merchant.placeholder);
    if (pad === 'method' && !onCard()) { pad = null; drawPads(); }
    const parts = [t.type !== 'transfer' && merchant, onCard() && methodButton, detailsButton, spend() && !t.history && !person(payer.spend) && splitButton].filter(Boolean);
    // Left alone when nothing changed, so the keyboard stays up while typing.
    if (parts.length !== quick.children.length || parts.some((x, i) => x !== quick.children[i])) quick.replaceChildren(...parts);
    // A choice made in the details keeps its place there.
    if (all) drawDetails(); exactField.hidden = t.milesMode !== 'exact';
    refresh();
  }

  const onCard = () => spend() && !t.history && m.cards.some((c) => c.id === payer.spend);
  function drawDetails() {
    const card = onCard(); explainRepeat();
    pads.method.replaceChildren(...(card ? [padHead('How You Paid'), radios(
      'method',
      METHODS.map((x) => [x.id, x.name]),
      t.method,
      (v) => { t.method = v; chose.method = true; reorder(); draw(false); if (pad && !usingKeys()) showPad(null); },
      'segmented two',
      'How You Paid'
    )] : []));
    more.replaceChildren(...[h('div', { class: 'between' }, h('h3', {}, 'Details'), button('Done', () => showDetails(false), 'small')), h('div', { class: 'stack' }, checked('Date', date), days),
      repeatField,
      field('Note', note),
      card && [h(
        'label',
        { class: 'switch' },
        h('span', {}, 'Foreign Currency', h('small', {}, 'Enter the amount billed in Singapore dollars')),
        h('input', { type: 'checkbox', checked: t.foreign, onchange: (e) => { t.foreign = e.target.checked; reorder(); draw(false); } })
      ),
        checked('Posting Date', post, 'The one on your bank statement, if it’s different.'),
        field('Miles', select([['auto', 'Work It Out'], ['bonus', 'Always Bonus Rate'], ['base', 'Base Rate Only'], ['none', 'Earns Nothing'], ['exact', 'Enter Exact Miles']], t.milesMode,
          { onchange: (e) => { t.milesMode = e.target.value; reorder(); draw(false); } })), exactField],
      h('div', { class: 'row' }, button('Save as Favourite', saveFavourite), existing && button('Copy', copy))].flat().filter(Boolean));
  }
  /** The details take the place of everything under the amount. */
  function showDetails(on) {
    details = on; if (on && pad) showPad(null); more.hidden = !on; dock.hidden = on; bottom.hidden = on; more.closest('form').classList.toggle('detailed', on); detailsButton.setAttribute('aria-expanded', String(on)); detailsButton.setAttribute('aria-pressed', String(on));
    if (on) { more.scrollIntoView({ block: 'start' }); if (usingKeys()) more.querySelector('button').focus({ preventScroll: true }); }
    else detailsButton.focus({ preventScroll: true });
  }

  /** Updates what depends on the amount and date, without moving anything. */
  function refresh() {
    sum.textContent = isSum(amount.value) && cents() != null ? `= ${money(cents())}` : '';
    const when = !isDate(date.value) ? 'Date' : date.value === m.today ? 'Today' : date.value === addDays(m.today, -1) ? 'Yesterday' : `${day(date.value)}${date.value.slice(0, 4) === m.today.slice(0, 4) ? '' : ` ${date.value.slice(0, 4)}`}`;
    detailsButton.textContent = when; detailsButton.setAttribute('aria-label', `Date and Details, ${when}`);
    methodButton.textContent = SHORT[t.method]; methodButton.setAttribute('aria-label', `How You Paid, ${METHODS.find((x) => x.id === t.method)?.name}`);
    for (const b of days.children) b.setAttribute('aria-pressed', String(date.value === addDays(m.today, Number(b.dataset.by))));
    // Equal and by-shares splits follow the amount as it changes.
    if (t.split && cents() > 0) t.split = shareOut(cents(), t.split);
    const friends = spend() && !person(payer.spend) ? t.split?.people.length : 0;
    splitButton.textContent = friends ? `${friends + (t.split.mine === 0 ? 0 : 1)} Ways` : 'Split'; splitButton.setAttribute('aria-pressed', String(!!friends));
    share.textContent = friends && cents() > 0 ? `Your share ${money(cents() - friendsPart(t))}` : '';
    // Smaller when it's long, or when there's something beside it.
    const beside = !!(sum.textContent || share.textContent); amount.classList.toggle('long', amount.value.length > (beside ? 6 : 9)); amount.classList.toggle('longer', amount.value.length > 14);
    favs.hidden = !!existing || !!amount.value || !!merchant.value || !m.favourites.length;
    const d = draft(); const showing = spend() && !t.history && t.milesMode !== 'exact' && d.amountCents > 0;
    const earns = new Map(showing ? m.cards.map((c) => [c.id, earning(c, d)]) : []);
    for (const b of top.querySelectorAll('[data-strip=pay] .pay')) {
      const e = earns.get(b.dataset.id); const flag = b.querySelector('.flag'); const line = b.querySelector('.earns');
      const miles = e ? `Est. ${count(e.miles)} miles` : ''; const note = { some: 'Part Bonus', none: 'Bonus Used Up' }[e?.bonusLeft] || '';
      if (line) line.textContent = miles;
      flag.hidden = !note; flag.textContent = note;
      b.setAttribute('aria-label', [b.dataset.name, miles, note].filter(Boolean).join(', '));
    }
    const side = top.querySelector('.side'); const to = top.querySelector('.side-to');
    if (to) { const c = m.cards.find((x) => x.id === t.toId); 
      // Tapping what's owed fills it in.
      if (c?.owed > 0) to.replaceChildren(h('button', { type: 'button', class: 'tip', onclick: () => { amount.value = centsInput(c.owed); refresh(); touched(); } }, `${money(c.owed)} owed`));
      else to.textContent = !usable('toId', t.toId) ? 'Choose' : m.name(t.toId); }
    if (side) {
      const id = spend() ? payer.spend : payer.own; const best = m.cards.reduce((a, c) => (!a || earns.get(c.id)?.miles > earns.get(a.id)?.miles ? c : a), null);
      // Only worth saying when another card would earn more.
      if (!existing && t.type === 'expense' && earns.has(id) && earns.get(best.id).miles > earns.get(id).miles) side.replaceChildren(h('button', { type: 'button', class: 'tip', onclick: () => { payer.spend = best.id; chose.payer = true; draw(); touched(); } }, `Most miles: ${best.name}`));
      else side.textContent = usable('accountId', id) ? `${person(id) && t.type === 'expense' ? 'Paid by ' : ''}${model().name(id)}` : 'Choose';
    }
  }

  /** Makes a category without losing the entry, then selects it. */
  function addCategory() {
    openCategory(null, { wanted: kind(), onDone: (id) => { m = model(); if (pad) { pad = null; drawPads(); } reveal = 'category'; pickCategory(id); } });
  }

  const wrongAmount = (text) => { problem.textContent = text; amount.setAttribute('aria-invalid', 'true'); if (details) showDetails(false); amount.focus(); return true; };
  const wrongBox = (text) => {
    const el = BOXES[text]; if (!el) return false;
    notes.get(el).textContent = text; el.setAttribute('aria-invalid', 'true'); if (!details) showDetails(true);
    el.closest('.field').scrollIntoView({ block: 'center' }); if (usingKeys()) el.focus({ preventScroll: true });
    return true;
  };
  function editSplit() {
    if (!(cents() > 0)) { wrongAmount('Enter the amount first.'); return; }
    settle();
    openSplit({ total: cents(), split: t.split, ask: t.type === 'expense', onDone: (split, when) => { t.split = split; chaseDays = when; draw(); touched(); } });
  }

  function suggest() {
    const typed = merchant.value.trim();
    const found = !existing && (t.type === 'expense' || t.type === 'income') && typed ? suggestMerchants(m.txns, typed, t.type).filter((x) => x.merchant !== typed) : [];
    suggestions.replaceChildren(...found.map((x) => h('button', { type: 'button', class: 'chip', onclick: () => {
      merchant.value = x.merchant; suggestions.replaceChildren();
      if (!chose.category && x.category && m.book.get(x.category)) { cat[kind()] = x.category; reveal = 'category'; }
      if (t.type === 'expense') { if (!chose.method) t.method = x.method || t.method; if (!chose.payer && known(x.accountId)) { payer.spend = x.accountId; reveal = 'pay'; } }
      reorder(); draw(); touched();
    } }, x.merchant)));
  }

  /** Reads the form. Returns a record, or a message saying what to fix. */
  function collect({ amountOptional = false } = {}) {
    const amountCents = cents();
    if (!(amountCents > 0) && !(amountOptional && !amount.value.trim())) return amount.value.trim() && (amountCents == null || amountCents < 0) ? ODD_AMOUNT : NO_AMOUNT;
    if (!isDate(date.value)) return NO_DATE;
    if (!spend() && !m.accounts.length) return 'Add a bank, cash or e-wallet account first.';
    const accountId = spend() ? payer.spend : payer.own;
    if (!usable('accountId', accountId)) return 'Choose how this was paid.';
    // An entry keeps the bank account it came from, even if the card is linked to another one later.
    const bankId = !spend() || !debit(accountId) ? null : existing?.accountId === accountId ? existing.bankId ?? null : debit(accountId).bankId;
    if (spend() && debit(accountId) && !bankId && !t.history && existing?.accountId !== accountId) return `Link ${debit(accountId).name} to a bank account first, under Accounts.`;
    const rec = { id: t.id, type: t.type, amountCents, date: date.value, accountId, note: note.value.trim(), createdAt: t.createdAt };
    if (spend()) {
      if (post.value && (!isDate(post.value) || post.value < date.value)) return EARLY_POST;
      let milesExact = null;
      if (t.milesMode === 'exact') {
        if (!/^\d{1,6}$/.test(exact.value.trim())) return ODD_MILES;
        milesExact = Number(exact.value);
      }
      Object.assign(
        rec,
        {
          merchant: merchant.value.trim(),
          category: cat.expense || 'other',
          ...(!cat.expense && t.milesType && { milesType: t.milesType }),
          ...(bankId && { bankId }),
          method: t.method,
          foreign: t.foreign,
          postDate: post.value && post.value !== date.value ? post.value : null,
          milesMode: t.milesMode,
          milesExact
        }
      );
      if (t.split?.people.length && !person(accountId)) {
        // Without an amount, a favourite keeps who to split with, and works out the shares when used.
        if (!amountCents) rec.split = { ...t.split, people: t.split.people.map((p) => ({ ...p, cents: 0 })) };
        else if (friendsPart(t) > amountCents) return 'Friends’ shares add up to more than the amount. Open the split and change them.';
        else rec.split = t.split;
      }
    } else if (t.type === 'transfer') {
      if (!usable('toId', t.toId)) return 'Choose where the money goes.';
      if (accountId === t.toId) return 'Choose two different accounts.';
      Object.assign(rec, { toId: t.toId, statementId: t.statementId });
    } else Object.assign(rec, { merchant: merchant.value.trim(), category: cat.income });
    if (t.history) { for (const k of ['method', 'foreign', 'postDate', 'milesMode', 'milesExact']) delete rec[k]; rec.history = true; }
    return rec;
  }
  function saveFavourite() {
    const rec = collect({ amountOptional: true });
    if (typeof rec === 'string') { ref.fail(rec); return; }
    const name = rec.merchant || (rec.type === 'transfer' ? `To ${m.name(rec.toId)}` : m.book.name(rec.category));
    if (attempt(() => store.put('favourites', { id: newId(), name, template: templateOf(rec) }))) toast(`${name} saved as a favourite`);
  }
  function copy() {
    const rec = collect();
    if (typeof rec === 'string') { ref.fail(rec); return; }
    ref.close(); openTxn(null, templateOf(rec));
  }

  /** Sets a reminder date for friends who don't already have one running. */
  function chase(rec) {
    if (!rec.split || !chaseDays) return [];
    return model().people.filter((p) => rec.split.people.some((x) => x.id === p.id) && (!p.chaseOn || p.balance <= 0))
      .flatMap(({ balance, ...p }) => ['accounts', { ...p, chaseOn: addDays(m.today, chaseDays) }]);
  }

  /** What later entries copy from a saved one, or null if something it uses is gone. */
  function laterOf(rec) {
    const card = debit(rec.accountId); const people = rec.split?.people || [];
    if (!known(rec.accountId) || (rec.toId && !known(rec.toId)) || (card && !card.bankId) || !people.every((p) => person(p.id))) return null;
    // Imported entries don't say how you paid, and later ones are ordinary entries.
    return templateOf({ ...(rec.history && spend() && { method: t.method, foreign: false, milesMode: 'auto' }), ...rec, ...(card && { bankId: card.bankId }) });
  }
  /** Saves the form. Returns a message if something needs fixing. */
  function save() {
    const rec = collect();
    if (typeof rec === 'string') return rec;
    const changed = existing && repeat.value !== (linked?.every || '');
    if (changed && !linked) {
      const template = laterOf(rec); if (!template) return NO_REPEAT;
      store.put('txns', rec, 'repeats', { id: newId(), ...schedule(), from: rec.id, template }, ...chase(rec));
    } else if (changed) {
      store.put('txns', rec, ...(repeat.value ? ['repeats', { ...linked, ...schedule() }] : []), ...chase(rec));
      if (!repeat.value) store.remove('repeats', linked.id);
    } else if (!existing && repeat.value) {
      const rep = { id: newId(), every: repeat.value, start: rec.date, template: templateOf(rec) };
      store.put('repeats', rep, 'txns', { ...rec, id: repeatTxnId(rep, rec.date) }, ...chase(rec));
      addDueEntries();
    } else store.put('txns', rec, ...chase(rec));
    if (spend() && !t.history && !person(rec.accountId)) store.setMeta({ accountId: rec.accountId, method: rec.method });
    forget();
    const m = model(); const name = m.name(rec.toId || rec.accountId); const sum = money(rec.amountCents); const extra = repeat.value || (chaseDays && rec.split);
    // A repeat or a reminder saves more than the entry, so there's no single step to undo.
    const undo = !extra && { label: 'Undo', run: () => attempt(() => { store.remove('txns', rec.id); toast('Entry removed'); }) };
    told = changed ? [repeat.value ? `Repeats ${EVERY.find(([k]) => k === repeat.value)[1].toLowerCase()}, next on ${nextOn(schedule())}` : 'Repeat stopped'] : existing ? ['Entry updated'] : spend() && !t.history && !cat.expense ? [`${sum} saved with no category`, { label: 'Choose', run: () => { const saved = store.state.txns.find((x) => x.id === rec.id && !x.deleted); if (saved) openTxn(saved); } }]
      : [{ transfer: `${sum} sent to ${name}`, income: `${sum} paid into ${name}`, refund: `${sum} refunded to ${name}` }[rec.type] || `${sum} saved, ${person(rec.accountId) ? 'paid by ' : ''}${name}`, undo];
  }
  let told = null;
  function saveAndAdd() {
    let wrong; try { wrong = save(); } catch (e) { wrong = e.message; }
    if (wrong) { ref.fail(wrong); return; }
    // Keeps the date, for catching up on a past day. The message comes last, so it's on top of the new form.
    ref.close(); openTxn(null, { type: t.type, date: date.value }); toast(...told);
  }

  let ref = null;
  const useFavourite = (template) => { ref.close(); openTxn(null, template); };
  // Fills the gap over the keypad until something is typed.
  const favs = h('div', { class: 'strip-row favs', role: 'group', 'aria-label': 'Favourites', hidden: true }, m.favourites.map((f) => h('button', { type: 'button', class: 'chip', onclick: () => useFavourite(f.template) }, f.name)));
  if (m.favourites.length) oneStop(favs);
  const bottom = h('div', { class: 'bottom' }, quick, suggestions, favs);
  const types = (existing || !t.statementId) && radios('type', TYPES, t.type, (v) => { t.type = v; suggestions.replaceChildren(); if (pad) { pad = null; drawPads(); } reorder(); draw(); touched(); }, 'segmented words', 'Type');
  reorder();
  ref = sheet({
    title: existing ? 'Edit Entry' : t.statementId ? 'Pay Bill' : 'Add Entry', cls: 'entry-sheet',
    body: [types, h('div', { class: 'amount-row' }, h('span', { class: 'sign', 'aria-hidden': 'true' }, 'S$'), amount, h('div', { class: 'asides' }, problem, sum, share)), heard, top, more],
    end: existing || t.statementId ? h('span') : button('Favourites', () => openFavourites(useFavourite), 'quiet'),
    // Save stays in reach at the bottom, whatever is open above it.
    footer: [
      bottom,
      dock,
      h(
        'div',
        { class: 'save-bar' },
        existing ? button(
          'Delete',
          async () => { if (await remove(t)) ref.close(); },
          'danger'
        ) : !t.statementId && button('Save and Add', saveAndAdd),
        h('button', { type: 'submit', class: 'btn primary' }, 'Save')
      )
    ],
    onSave: () => { const wrong = save(); if (!wrong) toast(...told); return wrong; },
    onClose: forget,
    onCancel: () => { if (held) toast(existing ? 'Changes discarded' : 'Entry discarded', { label: 'Undo', run: () => openTxn(existing, preset, held) }); },
    onFail: (text) => { return wrongBox(text) || ((text === NO_AMOUNT || text === ODD_AMOUNT) && wrongAmount(text)); },
  });
  for (const kind of ['input', 'change']) ref.form.addEventListener(kind, touched);
  if (draft0) repeat.value = draft0.repeat || '';
  draw();
  if (!existing && !t.amountCents) amount.focus();
  // Brought back, so it's kept again straight away.
  if (draft0) touched();
  if (draft0 && !undone) toast('Your unfinished entry', { label: 'Start Again', run: () => { ref.close(); openTxn(); } });
}

async function remove(t) {
  return await ask('Delete this entry?', 'Balances, caps and miles will be recalculated.', 'Delete') && attempt(() => {
    const saved = store.state.txns.find((x) => x.id === t.id); store.remove('txns', t.id);
    toast('Entry deleted', saved && { label: 'Undo', run: () => attempt(() => store.put('txns', saved)) });
  });
}
function openAdjustment(t) {
  sheet({ title: 'Balance Adjustment', body: h('p', {}, `${money(t.amountCents)} on ${model().name(t.accountId)}. Delete it to go back to the calculated balance.`), onDelete: () => remove(t) });
}
/** Pre-fills a transfer that pays off one statement. */
export const payPreset = (card, s) => ({
  type: 'transfer',
  toId: card.id,
  statementId: s.id,
  amountCents: s.remainingCents,
  accountId: (model().accounts.find((a) => a.id === card.payFromId) || model().accounts[0])?.id
});
