import { h, icon, iconButton, tile, cardArt, sheet, field, line, nextId, input, select, radios, toast, ask, attempt, button } from '../ui.js';
import { model, store, newId, addDueEntries } from '../model.js';
import { METHODS, presetById } from '../presets.js';
import { categoryLook } from '../icons.js';
import { previewMiles, wholeMiles } from '../domain/miles.js';
import { centsInput, count, money } from '../domain/money.js';
import { calcCents, isSum } from '../domain/calc.js';
import { suggestMerchants } from '../domain/ledger.js';
import { EVERY, repeatTxnId } from '../domain/repeats.js';
import { isDate, addDays, showDay } from '../domain/dates.js';
import { friendsPart, shareOut } from '../domain/split.js';
import { openSplit } from './split.js';
import { openAccount } from './accounts.js';
import { openCategory, openFavourites } from './manage.js';

const TYPES = [['income', 'Income'], ['expense', 'Expense'], ['transfer', 'Transfer'], ['refund', 'Refund']];
const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '.', '0', 'erase', '+'];
const WORDS = { '÷': 'Divide', '×': 'Multiply', '−': 'Subtract', '+': 'Add', '.': 'Decimal point', erase: 'Erase last' };
const TEMPLATE_KEYS = ['type', 'amountCents', 'accountId', 'toId', 'merchant', 'note', 'category', 'method', 'foreign', 'milesMode', 'milesExact', 'split', 'bankId', 'milesType'];
const templateOf = (rec) => Object.fromEntries(TEMPLATE_KEYS.filter((k) => rec[k] != null).map((k) => [k, rec[k]]));

/**
 * Add or edit an entry. `preset` pre-fills a new one, such as a favourite or statement payment.
 * A fresh entry steps through amount, category and account; afterwards each can be tapped to change.
 */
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
  const payer = { spend: t.accountId, own: isAccount(t.accountId) || (t.type === 'transfer' && known(t.accountId) && !debit(t.accountId)) || (!spend() && original('accountId', t.accountId)) ? t.accountId : m.accounts[0]?.id };
  let chaseDays = null;
  const fresh = !existing && !preset.amountCents && !preset.category;
  let steps = fresh;
  let panel = fresh || (!existing && !t.amountCents) ? 'amount' : null;

  const amount = input({ class: 'amount', inputmode: 'none', placeholder: '0.00', value: centsInput(t.amountCents), 'aria-label': 'Amount in Singapore dollars', oninput: () => refresh(), onfocus: () => show('amount'),
    onkeydown: (e) => { if (e.key === 'Enter' && steps) { e.preventDefault(); amountDone(); } } });
  const sum = h('output', { class: 'sum num' });
  const suggestions = h('div', { class: 'chips' });
  const merchant = input({ value: t.merchant || '', maxlength: 100, oninput: () => suggest(), onfocus: () => show(null) });
  // The date is written out with its day, and the phone's own picker sits invisibly on top.
  const date = input({ type: 'date', value: t.date, onchange: () => refresh(), onclick: () => { try { date.showPicker(); } catch { /* the browser opens it itself */ } } });
  const dateText = h('span', { class: 'date-text', 'aria-hidden': 'true' });
  // One tap between the two days most entries are for.
  const dayChip = h('button', { type: 'button', class: 'btn quiet small', onclick: () => { date.value = date.value === m.today ? addDays(m.today, -1) : m.today; touched(); refresh(); } });
  const post = input({ type: 'date', value: t.postDate || '', onchange: () => refresh() });
  const note = input({ value: t.note || '', maxlength: 300 });
  const exact = input({ inputmode: 'numeric', value: t.milesExact ?? '' });
  const exactField = field('Miles Earned', exact);
  const repeat = select([['', 'Doesn’t Repeat'], ...EVERY], '');
  const fields = h('div', { class: 'fields' });
  const tip = h('div', { class: 'tip', hidden: true });
  const dock = h('div', { class: 'dock' });
  // An old form can still be closing, so ids are never shared.
  date.id = nextId(); amount.id = nextId();
  const dateRow = h('div', { class: 'line date-row' }, h('label', { for: date.id }, 'Date'), h('span', { class: 'date-box' }, dateText, date), dayChip);
  const amountRow = h('div', { class: 'line amount-row' }, h('label', { for: amount.id }, 'Amount'), h('span', { class: 'sign', 'aria-hidden': 'true' }, 'S$'), amount);
  const touched = () => ref?.touched();
  /** A card's picture. Other accounts go by name. */
  const badge = (id) => { const c = m.cards.find((x) => x.id === id); return c ? cardArt(presetById(c.presetId)) : null; };
  // How often each category is used, so the usual ones come first.
  const used = new Map(); for (const x of m.txns) if (x.category) used.set(x.category, (used.get(x.category) || 0) + 1);
  const usual = () => { const all = m.book.top(kind()).flatMap((c) => [c, ...m.book.children(c.id)]); return [...all.filter((c) => used.has(c.id)).sort((a, b) => used.get(b.id) - used.get(a.id)), ...all.filter((c) => !used.has(c.id) && !c.parentId)].slice(0, 4); };

  const cents = () => calcCents(amount.value);
  const kind = () => (t.type === 'income' ? 'income' : 'expense');
  const draft = () => ({ ...t, history: false, category: cat.expense || 'other', milesType: cat.expense ? m.book.milesType(cat.expense) : t.milesType || 'other', amountCents: Math.max(0, cents() || 0), date: isDate(date.value) ? date.value : t.date, postDate: isDate(post.value) ? post.value : null });
  const ranked = () => {
    const d = draft();
    const list = m.cards.map((c) => { const e = t.milesMode === 'exact' ? { miles: 0, label: '' } : previewMiles(c, m.txns, d); return { c, label: e.label, miles: Math.abs(wholeMiles(e.miles)) }; });
    return d.amountCents ? list.sort((a, b) => b.miles - a.miles) : list;
  };
  const showMiles = () => !t.history && cents() > 0 && t.milesMode !== 'exact';

  const values = {};
  let browsing = false;
  const row = (name, label) => {
    values[name] = h('span', { class: 'value' });
    return h('button', { type: 'button', class: 'pick', 'data-panel': name, 'aria-expanded': 'false', onclick: () => { show(panel === name ? null : name); focusChoice(); } }, h('span', { class: 'label' }, label), values[name]);
  };
  const setValue = (name, text, detail, picture) => values[name]?.replaceChildren(h('span', {}, h('span', { class: 'name' }, text), detail && h('small', {}, detail)), ...(picture ? [picture] : []));

  /** Updates everything that depends on the amount, date, method or choices, without rebuilding the form. */
  function refresh() {
    amount.classList.toggle('long', amount.value.length > 9);
    dateText.textContent = isDate(date.value) ? `${showDay(date.value)}${date.value.slice(0, 4) === m.today.slice(0, 4) ? '' : ` ${date.value.slice(0, 4)}`}` : 'Choose';
    dayChip.textContent = date.value === m.today ? 'Yesterday' : 'Today';
    sum.textContent = isSum(amount.value) && cents() != null ? `= ${money(cents())}` : 'Amount';
    tip.hidden = true;
    if (spend()) {
      const r = ranked(); const mine = r.find((x) => x.c.id === payer.spend);
      setValue('account', usable('accountId', payer.spend) ? model().name(payer.spend) : 'Choose', mine && showMiles() && `Est. ${count(mine.miles)} miles`, badge(payer.spend));
      // Only worth saying when another card would earn more.
      if (!existing && t.type === 'expense' && mine && showMiles() && r[0].miles > mine.miles) {
        tip.hidden = false;
        tip.replaceChildren(h('span', { class: 'grow' }, `Est. ${count(r[0].miles)} with ${r[0].c.name}`), button('Switch', () => { payer.spend = r[0].c.id; touched(); refresh(); fields.querySelector('[data-panel=account]')?.focus(); }, 'quiet small'));
      }
    } else { setValue('account', usable('accountId', payer.own) ? model().name(payer.own) : 'Choose', null, badge(payer.own)); setValue('to', usable('toId', t.toId) ? m.name(t.toId) : 'Choose', null, t.toId && badge(t.toId)); }
    const how = fields.querySelector('.how'); if (how) how.hidden = !m.cards.some((c) => c.id === payer.spend);
    // Equal and by-shares splits follow the amount as it changes.
    if (t.split && cents() > 0) t.split = shareOut(cents(), t.split);
    const friends = t.split?.people.length;
    setValue('split', friends ? `${friends} ${friends === 1 ? 'person' : 'people'}` : 'Not Split', friends && cents() > 0 && `Your share ${money(cents() - friendsPart(t))}`);
    const splitRow = fields.querySelector('[data-panel=split]'); if (splitRow) splitRow.hidden = !!person(payer.spend);
    setValue('category', cat[kind()] ? m.book.fullName(cat[kind()]) : 'No Category', null, cat[kind()] && tile(categoryLook(cat[kind()], m.book)));
    if (panel === 'account' || panel === 'to') drawDock();
  }
  function show(name) {
    if (panel === name && dock.childNodes.length) return;
    panel = name; drawDock();
    if (name) requestAnimationFrame(() => (name === 'amount' ? amount : fields.querySelector(`[data-panel=${name}]`))?.scrollIntoView({ block: 'nearest' }));
  }
  /** After a choice: a fresh entry moves on to the next step, otherwise the panel closes. */
  function next(from) {
    const order = t.type === 'transfer' ? ['amount', 'account', 'to'] : ['amount', 'category', 'account'];
    const to = steps ? order[order.indexOf(from) + 1] : null;
    if (!to) steps = false;
    panel = undefined; show(to || null); refresh();
    if (to) focusChoice(); else fields.querySelector(`[data-panel=${from}]`)?.focus();
  }
  const settle = () => { if (isSum(amount.value) && cents() != null) amount.value = centsInput(cents()); };
  const amountDone = () => { settle(); next('amount'); };
  /** Moves to the current choice in the open panel, so a keyboard can reach it. */
  function focusChoice() {
    const body = dock.querySelector('.dock-body');
    (body?.querySelector(':checked, [aria-pressed=true]') || body?.querySelector('input, button'))?.focus({ preventScroll: true });
  }

  function choice(name, id, text, detail, value, selected, pick) {
    const picture = badge(id);
    // Arrow keys move through the choices. A tap, Space or Enter settles on one.
    return h('label', { class: 'choice' }, h('input', { type: 'radio', name, value: id, checked: selected,
      onclick: () => { pick(id); if (browsing) { browsing = false; refresh(); focusChoice(); } else next(panel); },
      onkeydown: (e) => { browsing = e.key.startsWith('Arrow'); if (e.key === 'Enter') { e.preventDefault(); pick(id); next(panel); } }, onkeyup: () => { browsing = false; } }), picture,
      h('span', { class: 'grow' }, h('strong', {}, text), detail && h('small', {}, detail)), value && h('span', { class: 'num' }, value));
  }
  const accountChoices = (name, chosen, pick) => m.accounts.map((a) => choice(name, a.id, a.name, null, money(a.balance), chosen === a.id, pick));
  /** Debit cards spend from their bank account, so one has to be linked first. */
  const debitChoices = () => m.debits.map((d) => choice('pay', d.id, d.name, d.bankId ? `From ${m.name(d.bankId)}` : 'Link a bank account first', d.bankId ? money(m.accounts.find((a) => a.id === d.bankId).balance) : null, payer.spend === d.id, (id) => { payer.spend = id; }));
  const owes = (p) => (p.balance > 0 ? `Owes you ${money(p.balance)}` : p.balance < 0 ? `You owe ${money(-p.balance)}` : 'Settled');
  const peopleChoices = (name, chosen, detail, pick) => model().people.map((p) => choice(name, p.id, p.name, `${detail}. ${owes(p)}`, null, chosen === p.id, pick));
  const categoryButton = (c, text, chosen) => h('button', { type: 'button', class: 'key cat-key', 'aria-pressed': String(chosen), onclick: () => {
    cat[kind()] = c.id; touched();
    if (text === c.name && m.book.children(c.id).length) { drawDock(); refresh(); } else next('category');
  } }, !c.parentId && text === c.name && tile(categoryLook(c.id, m.book)), h('span', {}, text));
  /** A usual category beside the keypad. It finishes the amount too, which saves two taps. */
  const shortcut = (c) => h('button', { type: 'button', class: 'key cat-key', 'aria-pressed': String(cat[kind()] === c.id), onclick: () => {
    cat[kind()] = c.id; touched();
    if (!(cents() > 0)) { drawDock(); refresh(); return; }
    settle(); next('category');
  } }, tile(categoryLook(c.id, m.book)), h('span', {}, c.name));

  const PANELS = {
    amount: [null, () => [t.type !== 'transfer' && usual().length > 0 && h('div', { class: 'cat-grid often', role: 'group', 'aria-label': 'Usual categories' }, usual().map(shortcut)), h('div', { class: 'keypad' }, KEYS.map((k) => h('button', { type: 'button', class: `key ${WORDS[k] && k !== '.' ? 'op' : ''}`, 'aria-label': WORDS[k], onclick: () => { amount.value = k === 'erase' ? amount.value.slice(0, -1) : amount.value + k; touched(); refresh(); } }, k === 'erase' ? icon('erase') : k)))]],
    category: ['Category', () => {
      const chosen = cat[kind()]; const root = chosen && m.book.root(chosen); const subs = root ? m.book.children(root) : [];
      const first = [...new Set(usual().map((c) => m.book.root(c.id)))]; const place = (c) => { const i = first.indexOf(c.id); return i < 0 ? first.length : i; };
      const grid = h('div', { class: 'cat-grid' }, [...m.book.top(kind())].sort((a, b) => place(a) - place(b)).map((c) => categoryButton(c, c.name, root === c.id)));
      return [subs.length > 0 && h('div', { class: 'cat-grid subs' }, categoryButton(m.book.get(root), `All ${m.book.name(root)}`, chosen === root), subs.map((c) => categoryButton(c, c.name, chosen === c.id))), m.book.top(kind()).length ? grid : h('div', { class: 'empty' }, h('p', {}, 'No categories yet. Make one, or carry on without.')),
        button(steps ? 'Skip' : 'No Category', () => { cat[kind()] = null; touched(); next('category'); }, 'wide')];
    }],
    account: ['', () => h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Account' }, spend()
      ? [...ranked().map(({ c, label, miles }) => choice('pay', c.id, c.name, showMiles() ? label : c.last4 && `Ending ${c.last4}`, showMiles() ? `${count(miles)} miles` : null, payer.spend === c.id, (id) => { payer.spend = id; })), ...debitChoices(), ...accountChoices('pay', payer.spend, (id) => { payer.spend = id; }), ...peopleChoices('pay', payer.spend, t.type === 'refund' ? 'They received it for you' : 'They paid for you', (id) => { payer.spend = id; })]
      : [...accountChoices('pay', payer.own, (id) => { payer.own = id; }), ...(t.type === 'transfer' ? peopleChoices('pay', payer.own, 'They’re paying you back', (id) => { payer.own = id; }) : [])])],
    to: ['To', () => h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'To' }, m.cards.map((c) => choice('to', c.id, c.name, 'Bill Payment', `${money(c.owed)} owed`, t.toId === c.id, (id) => { if (id !== t.toId) t.statementId = null; t.toId = id; })), accountChoices('to', t.toId, (id) => { t.toId = id; t.statementId = null; }), peopleChoices('to', t.toId, 'You’re paying them back', (id) => { t.toId = id; t.statementId = null; }))],
  };
  const accountLabel = () => ({ expense: 'Account', refund: 'Refund To', income: 'Account', transfer: 'From' })[t.type];
  function drawDock() {
    fields.querySelectorAll('.pick').forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.panel === panel)));
    amountRow.classList.toggle('on', panel === 'amount');
    if (!panel) { dock.replaceChildren(); return; }
    const [name, make] = PANELS[panel];
    const scroll = dock.querySelector('.dock-body')?.scrollTop || 0;
    dock.replaceChildren(h('div', { class: 'dock-head' }, h('strong', { class: 'grow' }, name === null ? sum : name || accountLabel()), panel === 'category' && button('New Category', addCategory, 'quiet'),
      name === null ? button(steps ? 'Next' : 'Done', amountDone, 'quiet done') : button('Close', () => { steps = false; show(null); }, 'quiet')), h('div', { class: 'dock-body' }, [make()].flat().filter(Boolean)));
    dock.querySelector('.dock-body').scrollTop = dock.dataset.panel === panel ? scroll : 0;
    dock.dataset.panel = panel;
  }

  /** Makes a category without losing the entry, then selects it. */
  function addCategory() {
    openCategory(null, { wanted: kind(), onDone: (id) => { m = model(); cat[kind()] = id; touched(); next('category'); } });
  }

  function editSplit() {
    if (!(cents() > 0)) { toast('Enter the amount first.'); show('amount'); return; }
    steps = false; show(null);
    openSplit({ total: cents(), split: t.split, ask: t.type === 'expense', onDone: (split, days) => { t.split = split; chaseDays = days; refresh(); } });
  }

  function suggest() {
    const typed = merchant.value.trim();
    const found = !existing && (t.type === 'expense' || t.type === 'income') && typed ? suggestMerchants(m.txns, typed, t.type).filter((x) => x.merchant !== typed) : [];
    suggestions.replaceChildren(...found.map((x) => h('button', { type: 'button', class: 'chip', onclick: () => {
      merchant.value = x.merchant; suggestions.replaceChildren();
      if (x.category && m.book.get(x.category)) cat[kind()] = x.category;
      if (t.type === 'expense') { t.method = x.method || t.method; draw(); if (known(x.accountId)) payer.spend = x.accountId; }
      refresh();
    } }, x.merchant)));
  }

  function draw() {
    for (const k of Object.keys(values)) delete values[k];
    exactField.hidden = t.milesMode !== 'exact';
    if (t.type === 'income' && !isAccount(payer.own) && !original('accountId', payer.own)) payer.own = m.accounts[0]?.id;
    if (t.type === 'transfer' && !usable('toId', t.toId)) t.toId = m.cards[0]?.id || m.accounts.find((a) => a.id !== payer.own)?.id || null;
    const group = (...rows) => h('div', { class: 'form-group' }, rows.flat().filter(Boolean));
    const able = spend() || m.accounts.length;
    const main = !able ? [] : t.type === 'transfer' ? [row('account', accountLabel()), row('to', 'To')] : [row('category', 'Category'), row('account', accountLabel()), tip,
      spend() && !t.history && h('div', { class: 'line how' }, h('span', { class: 'label' }, 'Paid By'), radios('method', METHODS.map((x) => [x.id, x.name]), t.method, (v) => { t.method = v; refresh(); }, 'segmented', 'How You Paid'))];
    const more = spend() && !t.history && group(h('label', { class: 'switch' }, h('span', {}, 'Foreign Currency', h('small', {}, 'Enter the amount billed in Singapore dollars')), h('input', { type: 'checkbox', checked: t.foreign, onchange: (e) => { t.foreign = e.target.checked; refresh(); } })),
      line('Posting Date', post));
    fields.replaceChildren(...[t.history && h('p', { class: 'hint' }, 'Imported history. It counts in stats and budgets, but not in balances, bills or miles.'), !able && h('p', { class: 'hint' }, 'Add a bank, cash or e-wallet account first.'),
      group(dateRow, amountRow, main, t.type !== 'transfer' && line(t.type === 'income' ? 'From' : 'Merchant', merchant, suggestions), line('Note', note),
        spend() && !t.history && h('button', { type: 'button', class: 'pick', 'data-panel': 'split', onclick: editSplit }, h('span', { class: 'label' }, 'Split With Friends'), values.split = h('span', { class: 'value' }))),
      h('details', { open: !!(t.postDate || (spend() && (t.foreign || t.milesMode !== 'auto'))) }, h('summary', {}, 'More Options'), more,
        more && h('p', { class: 'hint' }, 'The posting date is the one on your bank statement, if it’s different.'),
        !existing && !t.statementId && t.type !== 'refund' && field('Repeat', repeat, 'Later entries are added for you when you open the app.'),
        spend() && !t.history && [field('Miles', select([['auto', 'Work It Out'], ['bonus', 'Always Bonus Rate'], ['base', 'Base Rate Only'], ['none', 'Earns Nothing'], ['exact', 'Enter Exact Miles']], t.milesMode,
          { onchange: (e) => { t.milesMode = e.target.value; exactField.hidden = t.milesMode !== 'exact'; refresh(); } })), exactField],
        h('div', { class: 'row' }, button('Save as Favourite', saveFavourite), existing && button('Copy', copy)))].filter(Boolean));
    suggestions.replaceChildren();
    if (t.type === 'transfer' && panel === 'category') panel = null;
    if (t.type !== 'transfer' && panel === 'to') panel = null;
    drawDock(); refresh();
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
      Object.assign(rec, { merchant: merchant.value.trim(), category: cat.expense || 'other', ...(!cat.expense && t.milesType && { milesType: t.milesType }), ...(bankId && { bankId }), method: t.method, foreign: t.foreign, postDate: post.value && post.value !== date.value ? post.value : null, milesMode: t.milesMode, milesExact });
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
  ref = sheet({
    title: existing ? 'Edit Entry' : t.statementId ? 'Pay Statement' : 'Add Entry', cls: 'entry-sheet',
    body: [(existing || !t.statementId) && radios('type', TYPES, t.type, (v) => { t.type = v; draw(); }, 'segmented', 'Type'), fields],
    end: existing || t.statementId ? h('span') : iconButton('star', 'Favourites', () => openFavourites((template) => { ref.close(); openTxn(null, template); })),
    // Save stays in reach at the bottom, whatever is open above it.
    footer: [dock, h('div', { class: 'save-bar' }, !existing && !t.statementId && button('Save and Add', saveAndAdd), h('button', { type: 'submit', class: 'btn primary' }, 'Save'))],
    onSave: save,
    onDelete: existing && (() => remove(t)),
  });
  draw();
  if (panel === 'amount') amount.focus();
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
export const payPreset = (card, s) => ({ type: 'transfer', toId: card.id, statementId: s.id, amountCents: s.remainingCents, accountId: (model().accounts.find((a) => a.id === card.payFromId) || model().accounts[0])?.id });
