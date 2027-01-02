import { h, icon, iconButton, tile, sheet, field, nextId, input, select, radios, toast, ask, attempt, button } from '../ui.js';
import { model, store, newId, addDueEntries } from '../model.js';
import { METHODS } from '../presets.js';
import { categoryLook } from '../icons.js';
import { previewMiles, wholeMiles } from '../domain/miles.js';
import { centsInput, count, money } from '../domain/money.js';
import { calcCents, isSum } from '../domain/calc.js';
import { suggestMerchants } from '../domain/ledger.js';
import { EVERY, repeatTxnId } from '../domain/repeats.js';
import { isDate, addDays } from '../domain/dates.js';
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

const SHORT = { tap: 'Tap', online: 'Online', card: 'Card', inapp: 'In-App' };

/** Add or edit an entry, all on one page. `preset` pre-fills a new one, such as a favourite or statement payment. */
export function openTxn(existing, preset = {}) {
  let m = model();
  if (!existing && !m.accounts.length && !m.cards.length) { toast('Add a card or an account first.', { label: 'Add Account', run: () => openAccount() }); return; }
  const last = store.meta;
  const isAccount = (id) => m.accounts.some((a) => a.id === id);
  const person = (id) => model().people.find((p) => p.id === id);
  const debit = (id) => m.debits.find((d) => d.id === id);
  const known = (id) => isAccount(id) || !!debit(id) || !!person(id) || m.cards.some((c) => c.id === id);
  const t = {
    id: newId(), type: 'expense', amountCents: null, date: m.today, postDate: null, merchant: '', note: '',
    method: last.method || 'tap', foreign: false, milesMode: 'auto', milesExact: null,
    accountId: known(last.accountId) ? last.accountId : (m.cards[0] || m.accounts[0])?.id,
    toId: null, statementId: null, createdAt: Date.now(), ...preset, ...existing,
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
  let chaseDays = null;
  let details = false;

  const amount = input({ class: 'amount', inputmode: 'none', placeholder: '0.00', value: centsInput(t.amountCents), 'aria-label': 'Amount in Singapore dollars', oninput: () => refresh(),
    // Enter finishes a sum and moves on, rather than saving a half-filled entry.
    onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); settle(); refresh(); top.querySelector('button')?.focus(); } } });
  amount.id = nextId();
  const sum = h('output', { class: 'sum num muted' }); const share = h('span', { class: 'share num muted' });
  const suggestions = h('div', { class: 'chips' });
  const merchant = input({ value: t.merchant || '', maxlength: 100, oninput: () => suggest() });
  const date = input({ type: 'date', value: t.date, onchange: () => { reorder(); refresh(); } });
  const dayChip = (text, by) => h('button', { type: 'button', class: 'chip', 'data-by': by, onclick: () => { date.value = addDays(m.today, by); touched(); refresh(); } }, text);
  const days = h('div', { class: 'chips' }, dayChip('Today', 0), dayChip('Yesterday', -1));
  const post = input({ type: 'date', value: t.postDate || '', onchange: () => refresh() });
  const note = input({ value: t.note || '', maxlength: 300 });
  const exact = input({ inputmode: 'numeric', value: t.milesExact ?? '' });
  const exactField = field('Miles Earned', exact);
  const repeat = select([['', 'Doesn’t Repeat'], ...EVERY], '');
  const top = h('div', {}); const quick = h('div', { class: 'quick' }); const more = h('div', { class: 'details stack', hidden: true });
  const splitButton = h('button', { type: 'button', class: 'chip split-button', onclick: () => editSplit() });
  const detailsButton = h('button', { type: 'button', class: 'chip details-button', 'aria-expanded': 'false', onclick: () => showDetails(!details) });
  const dock = h(
    'div',
    { class: 'dock' },
    h(
      'div',
      { class: 'keypad' },
      KEYS.map((k) => h(
        'button',
        {
          type: 'button',
          class: `key ${WORDS[k] && k !== '.' ? 'op' : ''}`,
          'aria-label': WORDS[k],
          onclick: () => { amount.value = k === 'erase' ? amount.value.slice(0, -1) : amount.value + k; touched(); refresh(); }
        },
        k === 'erase' ? icon('erase') : k
      ))
    )
  );
  const touched = () => ref?.touched();
  // How often each category is used, so the usual ones come first. Counted once, so nothing moves while you're choosing.
  const used = new Map(); for (const x of m.txns) if (x.category) { const root = m.book.root(x.category); used.set(root, (used.get(root) || 0) + 1); }

  const cents = () => calcCents(amount.value);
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
  const milesOn = (c, d) => (t.milesMode === 'exact' || t.history ? 0 : Math.abs(wholeMiles(previewMiles(c, m.txns, d).miles)));
  /** Cards that earn the most come first. The order changes with the category or way of paying, but not while typing. */
  let order = [];
  const reorder = () => {
    const d = draft(); if (!d.amountCents) d.amountCents = 10000;
    order = t.type === 'expense' ? m.cards.map((c) => [c, milesOn(c, d)]).sort((a, b) => b[1] - a[1]).map(([c]) => c) : m.cards;
  };

  /** One way of paying: its picture, with what it would earn or what it's called underneath. */
  const option = (id, name, chosen, pick) => h(
    'button',
    { type: 'button', class: 'pay', 'data-id': id, 'aria-pressed': String(chosen), onclick: () => { pick(id); touched(); draw(); } },
    face(id, m, 'strip'),
    h('span', { 'data-name': name }, name)
  );
  /** A row of them. An account that's been deleted still shows on the entry that used it. */
  const options = (label, list, chosen, pick, key) => h('div', { class: 'strip-row', role: 'group', 'aria-label': label, 'data-strip': key },
    [
      ...(chosen && !list.some((x) => x.id === chosen) && usable(key === 'to' ? 'toId' : 'accountId', chosen) ? [{ id: chosen, name: m.name(chosen) }] : []),
      ...list
    ].map((x) => option(x.id, x.name, x.id === chosen, pick)));
  const people = () => model().people;

  function categories() {
    const chosen = cat[kind()]; const root = chosen && m.book.root(chosen); const subs = root ? m.book.children(root) : [];
    const set = (id) => () => { cat[kind()] = id; touched(); reorder(); draw(); };
    const list = m.book.top(kind()); const shown = root && !list.some((c) => c.id === root) ? [m.book.get(root), ...list] : list;
    const chip = (id, name) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(chosen === id), onclick: set(id) }, name);
    return [h('div', { class: 'strip-row', role: 'group', 'aria-label': 'Category', 'data-strip': 'category' }, [...shown].sort((a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0)).map((c) =>
      // Tapping the chosen one again takes it off.
      h('button', { type: 'button', class: 'cat-key', 'aria-pressed': String(root === c.id), onclick: set(chosen === c.id ? null : c.id) }, tile(categoryLook(c.id, m.book)), h('span', {}, c.name))),
    h('button', { type: 'button', class: 'cat-key', 'aria-label': 'New Category', onclick: addCategory }, h('span', { class: 'tile' }, icon('plus')), h('span', {}, 'New'))),
    subs.length > 0 && h(
      'div',
      { class: 'strip-row subs', role: 'group', 'aria-label': 'Subcategory', 'data-strip': 'subs' },
      chip(root, `All ${m.book.name(root)}`),
      subs.map((c) => chip(c.id, c.name))
    )];
  }
  const LABEL = { expense: 'Pay With', refund: 'Refund To', income: 'Paid Into', transfer: 'From' };
  const heading = (text, ...side) => h('div', { class: 'pay-head' }, h('h3', {}, text), side);

  /** Draws everything that depends on the type, category or account. What's typed stays in its boxes. */
  function draw(all = true) {
    if (t.type === 'income' && !isAccount(payer.own) && !original('accountId', payer.own)) payer.own = m.accounts[0]?.id;
    if (t.type === 'transfer' && !usable('toId', t.toId)) t.toId = m.cards[0]?.id || m.accounts.find((a) => a.id !== payer.own)?.id || null;
    const places = Object.fromEntries([...top.querySelectorAll('[data-strip]')].map((x) => [x.dataset.strip, x.scrollLeft]));
    const at = document.activeElement?.closest?.('.strip-row') && [document.activeElement.parentElement.dataset.strip, document.activeElement.textContent, document.activeElement.dataset.id];
    const able = spend() || m.accounts.length;
    top.replaceChildren(...[t.history && h('p', { class: 'hint' }, 'Imported history. It counts in stats and budgets, but not in balances, bills or miles.'),
      !able ? h('p', { class: 'hint' }, 'Add a bank, cash or e-wallet account first.')
        : [t.type !== 'transfer' && categories(), heading(LABEL[t.type], h('span', { class: 'side' })),
          spend() ? options(LABEL[t.type], [...order, ...m.debits, ...m.accounts, ...people()], payer.spend, (id) => { payer.spend = id; }, 'pay')
            : options(LABEL[t.type], [...m.accounts, ...(t.type === 'transfer' ? people() : [])], payer.own, (id) => { payer.own = id; }, 'pay'),
          t.type === 'transfer' && [
            heading('To', h('span', { class: 'side-to' })),
            options('To', [...m.cards, ...m.accounts, ...people()], t.toId, (id) => { if (id !== t.toId) t.statementId = null; t.toId = id; }, 'to')
          ]]].flat(Infinity).filter(Boolean));
    for (const x of top.querySelectorAll('[data-strip]')) {
      const key = x.dataset.strip; x.scrollLeft = places[key] ?? 0;
      // The chosen one is brought into view when the page opens.
      const on = x.querySelector('[aria-pressed=true]'); if (on && !(key in places) && on.offsetLeft + on.offsetWidth > x.clientWidth) x.scrollLeft = on.offsetLeft - (x.clientWidth - on.offsetWidth) / 2;
      if (at?.[0] === key) [...x.children].find((b) => (at[2] ? b.dataset.id === at[2] : b.textContent === at[1]))?.focus({ preventScroll: true });
    }
    merchant.placeholder = t.type === 'income' ? 'Paid By' : 'Merchant'; merchant.setAttribute('aria-label', merchant.placeholder);
    quick.replaceChildren(...[t.type !== 'transfer' && merchant, spend() && !t.history && !person(payer.spend) && splitButton, detailsButton].filter(Boolean));
    // A choice made in the details keeps its place there.
    if (all) drawDetails(); exactField.hidden = t.milesMode !== 'exact';
    refresh();
  }

  function drawDetails() {
    const card = spend() && !t.history && m.cards.some((c) => c.id === payer.spend);
    more.replaceChildren(...[h('div', { class: 'between' }, h('h3', {}, 'Details'), button('Done', () => showDetails(false), 'small')), h('div', { class: 'stack' }, field('Date', date), days),
      card && h(
        'div',
        { class: 'field how' },
        h('p', { class: 'label' }, 'How You Paid'),
        radios(
          'method',
          METHODS.map((x) => [x.id, x.name]),
          t.method,
          (v) => { t.method = v; reorder(); draw(false); },
          'segmented two',
          'How You Paid'
        )
      ),
      field('Note', note),
      !existing && !t.statementId && t.type !== 'refund' && field('Repeat', repeat, 'Later entries are added for you when you open the app.'),
      card && [h(
        'label',
        { class: 'switch' },
        h('span', {}, 'Foreign Currency', h('small', {}, 'Enter the amount billed in Singapore dollars')),
        h('input', { type: 'checkbox', checked: t.foreign, onchange: (e) => { t.foreign = e.target.checked; reorder(); draw(false); } })
      ),
        field('Posting Date', post, 'The one on your bank statement, if it’s different.'),
        field('Miles', select([['auto', 'Work It Out'], ['bonus', 'Always Bonus Rate'], ['base', 'Base Rate Only'], ['none', 'Earns Nothing'], ['exact', 'Enter Exact Miles']], t.milesMode,
          { onchange: (e) => { t.milesMode = e.target.value; reorder(); draw(false); } })), exactField],
      h('div', { class: 'row' }, button('Save as Favourite', saveFavourite), existing && button('Copy', copy))].flat().filter(Boolean));
  }
  /** The details take the keypad's place. */
  function showDetails(on) {
    details = on; more.hidden = !on; dock.hidden = on; detailsButton.setAttribute('aria-expanded', String(on)); detailsButton.setAttribute('aria-pressed', String(on));
    if (on) requestAnimationFrame(() => more.scrollIntoView({ block: 'start' }));
  }

  /** Updates what depends on the amount and date, without moving anything. */
  function refresh() {
    amount.classList.toggle('long', amount.value.length > 9); amount.classList.toggle('longer', amount.value.length > 14);
    sum.textContent = isSum(amount.value) && cents() != null ? `= ${money(cents())}` : '';
    const when = !isDate(date.value) ? 'Date' : date.value === m.today ? 'Today' : date.value === addDays(m.today, -1) ? 'Yesterday' : `${day(date.value)}${date.value.slice(0, 4) === m.today.slice(0, 4) ? '' : ` ${date.value.slice(0, 4)}`}`;
    const card = spend() && !t.history && m.cards.some((c) => c.id === payer.spend);
    detailsButton.textContent = card ? `${when}, ${SHORT[t.method]}` : when;
    for (const b of days.children) b.setAttribute('aria-pressed', String(date.value === addDays(m.today, Number(b.dataset.by))));
    // Equal and by-shares splits follow the amount as it changes.
    if (t.split && cents() > 0) t.split = shareOut(cents(), t.split);
    const friends = spend() && !person(payer.spend) ? t.split?.people.length : 0;
    splitButton.textContent = friends ? `${friends + (t.split.mine === 0 ? 0 : 1)} Ways` : 'Split'; splitButton.setAttribute('aria-pressed', String(!!friends));
    share.textContent = friends && cents() > 0 ? `Your share ${money(cents() - friendsPart(t))}` : '';
    const d = draft(); const showing = spend() && !t.history && t.milesMode !== 'exact' && d.amountCents > 0;
    const earns = new Map(showing ? m.cards.map((c) => [c.id, milesOn(c, d)]) : []);
    for (const b of top.querySelectorAll('[data-strip=pay] .pay')) {
      const label = b.lastElementChild;
      const n = earns.get(b.dataset.id);
      label.textContent = n == null ? label.dataset.name : `Est. ${count(n)} miles`;
      b.setAttribute('aria-label', n == null ? label.dataset.name : `${label.dataset.name}, ${label.textContent}`);
    }
    const side = top.querySelector('.side'); const to = top.querySelector('.side-to');
    if (to) { const c = m.cards.find((x) => x.id === t.toId); to.textContent = !usable('toId', t.toId) ? 'Choose' : c ? `${c.name}, ${money(c.owed)} owed` : m.name(t.toId); }
    if (side) {
      const id = spend() ? payer.spend : payer.own; const best = m.cards.reduce((a, c) => (!a || earns.get(c.id) > earns.get(a.id) ? c : a), null);
      // Only worth saying when another card would earn more.
      if (!existing && t.type === 'expense' && earns.has(id) && earns.get(best.id) > earns.get(id)) side.replaceChildren(h('button', { type: 'button', class: 'tip', onclick: () => { payer.spend = best.id; touched(); draw(); } }, `Most miles: ${best.name}`));
      else side.textContent = usable('accountId', id) ? `${person(id) && t.type === 'expense' ? 'Paid by ' : ''}${model().name(id)}` : 'Choose';
    }
  }

  /** Makes a category without losing the entry, then selects it. */
  function addCategory() {
    openCategory(null, { wanted: kind(), onDone: (id) => { m = model(); cat[kind()] = id; touched(); reorder(); draw(); } });
  }

  function editSplit() {
    if (!(cents() > 0)) { toast('Enter the amount first.'); amount.focus(); return; }
    settle();
    openSplit({ total: cents(), split: t.split, ask: t.type === 'expense', onDone: (split, when) => { t.split = split; chaseDays = when; touched(); draw(); } });
  }

  function suggest() {
    const typed = merchant.value.trim();
    const found = !existing && (t.type === 'expense' || t.type === 'income') && typed ? suggestMerchants(m.txns, typed, t.type).filter((x) => x.merchant !== typed) : [];
    suggestions.replaceChildren(...found.map((x) => h('button', { type: 'button', class: 'chip', onclick: () => {
      merchant.value = x.merchant; suggestions.replaceChildren();
      if (x.category && m.book.get(x.category)) cat[kind()] = x.category;
      if (t.type === 'expense') { t.method = x.method || t.method; if (known(x.accountId)) payer.spend = x.accountId; }
      reorder(); draw();
    } }, x.merchant)));
  }

  /** Reads the form. Returns a record, or a message saying what to fix. */
  function collect({ amountOptional = false } = {}) {
    const amountCents = cents();
    if (!(amountCents > 0) && !(amountOptional && !amount.value.trim())) return 'Enter an amount above zero, such as 12.50.';
    if (!isDate(date.value)) return 'Choose a date.';
    if (!spend() && !m.accounts.length) return 'Add a bank, cash or e-wallet account first.';
    const accountId = spend() ? payer.spend : payer.own;
    if (!usable('accountId', accountId)) return 'Choose how this was paid.';
    // An entry keeps the bank account it came from, even if the card is linked to another one later.
    const bankId = !spend() || !debit(accountId) ? null : existing?.accountId === accountId ? existing.bankId ?? null : debit(accountId).bankId;
    if (spend() && debit(accountId) && !bankId && !t.history && existing?.accountId !== accountId) return `Link ${debit(accountId).name} to a bank account first, under Accounts.`;
    const rec = { id: t.id, type: t.type, amountCents, date: date.value, accountId, note: note.value.trim(), createdAt: t.createdAt };
    if (spend()) {
      if (post.value && (!isDate(post.value) || post.value < date.value)) return 'The posting date can’t be before the purchase date.';
      let milesExact = null;
      if (t.milesMode === 'exact') {
        if (!/^\d{1,6}$/.test(exact.value.trim())) return 'Enter the miles as a whole number.';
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
    if (typeof rec === 'string') { toast(rec); return; }
    const name = rec.merchant || (rec.type === 'transfer' ? `To ${m.name(rec.toId)}` : m.book.name(rec.category));
    if (attempt(() => store.put('favourites', { id: newId(), name, template: templateOf(rec) }))) toast(`${name} saved as a favourite`);
  }
  function copy() {
    const rec = collect();
    if (typeof rec === 'string') { toast(rec); return; }
    ref.close(); openTxn(null, templateOf(rec));
  }

  /** Sets a reminder date for friends who don't already have one running. */
  function chase(rec) {
    if (!rec.split || !chaseDays) return [];
    return model().people.filter((p) => rec.split.people.some((x) => x.id === p.id) && (!p.chaseOn || p.balance <= 0))
      .flatMap(({ balance, ...p }) => ['accounts', { ...p, chaseOn: addDays(m.today, chaseDays) }]);
  }

  /** Saves the form. Returns a message if something needs fixing. */
  function save() {
    const rec = collect();
    if (typeof rec === 'string') return rec;
    if (!existing && repeat.value) {
      const rep = { id: newId(), every: repeat.value, start: rec.date, template: templateOf(rec) };
      store.put('repeats', rep, 'txns', { ...rec, id: repeatTxnId(rep, rec.date) }, ...chase(rec));
      addDueEntries();
    } else store.put('txns', rec, ...chase(rec));
    if (spend() && !t.history && !person(rec.accountId)) store.setMeta({ accountId: rec.accountId, method: rec.method });
    toast(existing ? 'Entry updated' : 'Entry saved');
  }
  function saveAndAdd() {
    let problem; try { problem = save(); } catch (e) { problem = e.message; }
    if (problem) { ref.fail(problem); return; }
    // Keeps the date, for catching up on a past day.
    ref.close(); openTxn(null, { type: t.type, date: date.value });
  }

  let ref = null;
  const types = (existing || !t.statementId) && radios('type', TYPES, t.type, (v) => { t.type = v; suggestions.replaceChildren(); reorder(); draw(); }, 'segmented words', 'Type');
  reorder();
  ref = sheet({
    title: existing ? 'Edit Entry' : t.statementId ? 'Pay Bill' : 'Add Entry', cls: 'entry-sheet',
    body: [types, h('div', { class: 'amount-row' }, h('span', { class: 'sign', 'aria-hidden': 'true' }, 'S$'), amount), h('div', { class: 'below' }, sum, share), top, quick, suggestions, more],
    end: existing || t.statementId ? h('span') : iconButton('star', 'Favourites', () => openFavourites((template) => { ref.close(); openTxn(null, template); })),
    // Save stays in reach at the bottom, whatever is open above it.
    footer: [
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
    onSave: save,
  });
  draw();
  if (!existing && !t.amountCents) amount.focus();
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
