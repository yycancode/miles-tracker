import { h, icon, sheet, field, input, moneyInput, select, button, iconButton, empty, ask, attempt, toast, section } from '../ui.js';
import { model, store, newId } from '../model.js';
import { ACCOUNT_KINDS } from '../presets.js';
import { money, parseCents, centsInput } from '../domain/money.js';
import { monthOf } from '../domain/dates.js';
import { effect, moved, worth } from '../domain/ledger.js';
import { groupOf, groups, moveGroup, moveItem } from '../domain/order.js';
import { openTxn } from './txn-form.js';
import { openCard, cardPage } from './cards.js';
import { personPage, personRow, openPerson } from './people.js';
import { day, unpaid } from './bills.js';
import { period, monthNav, swipe, totals, dayGroups, face, countSwitch, leftOut, leftOutNote, worthTone } from './shared.js';

let ordering = false; // arrows show only while putting accounts in order
window.addEventListener('hashchange', () => { ordering = false; });

/** Saves new places, touching only the accounts and cards that moved. */
const place = (order) => attempt(() => store.put(...['accounts', 'cards'].flatMap((k) => store.state[k]
  .filter((r) => order.has(r.id) && r.order !== order.get(r.id)).flatMap((r) => [k, { ...r, order: order.get(r.id) }]))));
const arrows = (id, name, i, count, move) => h('span', { class: 'movers' }, [['up', -1, i === 0], ['down', 1, i === count - 1]].map(([way, by, disabled]) => iconButton(
  way,
  `Move ${name} ${way}`,
  () => place(move(by)),
  { disabled, 'data-key': `${way}-${id}` }
)));

export function accounts(redraw) {
  const m = model();
  if (!m.accounts.length && !m.cards.length && !m.debits.length && !m.closed.length) return empty(
    'No accounts yet. Add your bank, cash and e-wallet balances.',
    button('Add Account', () => openAccount(), 'primary')
  );
  const { assets, debts } = worth(m);
  const link = (x, size, detail, cents, value = cents) => h(
    'li',
    {},
    h(
      'a',
      { class: 'item', href: `#account/${encodeURIComponent(x.id)}` },
      face(x.id, m, size),
      h('span', { class: 'grow' }, h('strong', {}, x.name), detail, cents != null && leftOut(x)),
      cents != null && h('span', { class: `num ${worthTone(x, value)}` }, money(cents))
    )
  );
  const group = (name, side, rows) => section(name, side != null && h('span', { class: 'num' }, side), h('ul', { class: 'list' }, rows));
  /** What's late on a card, in red, or else its next bill. */
  const due = (c) => {
    const bills = unpaid(c); const late = bills.filter((s) => s.status === 'overdue').reduce((n, s) => n + s.remainingCents, 0);
    return late ? h('small', { class: 'warn' }, `${money(late)} overdue`) : bills.length > 0 && h('small', {}, `${money(bills[0].remainingCents)} due ${day(bills[0].dueDate)}`);
  };
  /** A group's sum, from the accounts that count. */
  const sum = (list) => { const counted = list.filter((a) => !a.uncounted); return counted.length ? money(counted.reduce((n, a) => n + a.balance, 0)) : null; };
  const list = groups(m);
  /** Each group's side text, and how one of its rows looks. */
  const look = {
    cards: [() => 'Owed', (c) => link(c, 'mid', due(c), c.owed, -c.owed)],
    debits: [() => null, (d) => link(d, '', h('small', { class: d.bankId ? '' : 'warn' }, d.bankId ? `From ${m.name(d.bankId)}` : 'Link a bank account to use it'))],
    people: [() => null, personRow]
  };
  const shown = list.map(({ key, name, items }) => { const [side, row] = look[key] || [sum, (a) => link(a, '', null, a.balance)]; return group(name, side(items), items.map(row)); });
  const moving = () => list.map(({ key, name, items }, g) => section(
    name,
    list.length > 1 && arrows(key, name, g, list.length, (by) => moveGroup(list, g, by)),
    h('ul', { class: 'list' }, items.map((x, i) => h(
      'li',
      { class: 'item' },
      face(x.id, m, key === 'cards' ? 'mid' : ''),
      h('span', { class: 'grow' }, h('strong', {}, x.name)),
      items.length > 1 && arrows(x.id, x.name, i, items.length, (by) => moveItem(list, g, i, by))
    )))
  ));
  const reorder = button(ordering ? 'Done' : 'Reorder', () => { ordering = !ordering; redraw(); }, 'quiet');
  const actions = ordering ? [reorder] : [
    m.accounts.length > 0 && button([icon('transfer'), 'Transfer'], () => openTxn(null, { type: 'transfer' }), 'quiet'),
    list.flatMap((g) => g.items).length > 1 && reorder
  ].filter(Boolean);
  return { title: 'Accounts', actions, body: h(
    'div',
    { class: 'ledger beside' },
    h('div', { class: 'summary' }, totals([['Assets', assets, assets < 0 ? 'warn' : 'in'], ['Liabilities', debts, 'out'], ['Total', assets - debts, assets < debts ? 'warn' : '']], 'sum-up')),
    ordering ? moving() : shown,
    !ordering && m.closed.length > 0 && h('details', { class: 'band section' }, h('summary', {}, `Closed Accounts (${m.closed.length})`), h('ul', { class: 'list' }, m.closed.map((a) => link(a, '')))),
    !ordering && h('div', { class: 'toolbar' }, button('Add Account', () => openAccount()), button('Add Card', () => openCard()), button('Add Friend', () => openPerson()))) };
}

/** One account: its balance, and how each entry this month changed it. */
export function account(redraw, id) {
  const m = model();
  const friend = m.people.find((p) => p.id === id);
  if (friend) return personPage(friend);
  if (m.cards.some((c) => c.id === id)) return cardPage(redraw, id, 'accounts');
  const acc = [...m.accounts, ...m.debits, ...m.closed].find((a) => a.id === id); const isDebit = acc?.kind === 'debit';
  if (!acc) return { title: 'Accounts', back: 'accounts', body: empty('This account was deleted.') };
  const list = m.txns.filter((t) => monthOf(t.date) === period.value && (t.accountId === id || t.toId === id || t.bankId === id));
  const changes = list.map((t) => (isDebit || acc.closed ? moved : effect)(id, t));
  const up = changes.filter((n) => n > 0).reduce((a, b) => a + b, 0); const down = -changes.filter((n) => n < 0).reduce((a, b) => a + b, 0);
  return { title: acc.name, back: 'accounts', actions: [button('Edit', () => openAccount(acc), 'quiet')], body: [
    isDebit ? h(
      'p',
      { class: acc.bankId ? 'muted' : 'warn' },
      acc.bankId ? [
        'Spends from ',
        h('a', { href: `#account/${encodeURIComponent(acc.bankId)}` }, m.name(acc.bankId)),
        '.'
      ] : 'Tap Edit to link a bank account before spending with this card.'
    )
      : acc.closed ? h('p', { class: 'muted' }, 'Closed. It isn’t counted in your totals.') : h(
        'div',
        { class: 'lead' },
        h('p', { class: 'muted' }, acc.kind === 'loan' ? 'Owed' : 'Balance'),
        h('p', { class: `figure num ${worthTone(acc, acc.balance)}` }, money(acc.kind === 'loan' ? -acc.balance : acc.balance)),
        leftOutNote(acc)
      ),
    swipe(h(
      'div',
      { class: 'ledger section' },
      monthNav(redraw),
      totals(isDebit ? [['Refunds', up, 'in'], ['Purchases', down, 'out']] : [['Money In', up, 'in'], ['Money Out', down, 'out'], ['Change', up - down]]),
      list.length ? dayGroups(list, m, { forId: id }) : h('p', { class: 'muted section' }, 'Nothing recorded this month.')), redraw)] };
}

/** Adds or edits an account. A debit card has a bank account in place of a balance. */
export function openAccount(a) {
  const m = model();
  const name = input({ value: a?.name || '', maxlength: 60, placeholder: 'For example, DBS Multiplier' });
  let loan = a?.kind === 'loan';
  const kind = select(ACCOUNT_KINDS.map(([k, , one]) => [k, one]), a?.kind || 'bank', { onchange: () => {
    // The box shows what you owe on a loan, so flip it to keep the same real balance.
    const v = a && loan !== (kind.value === 'loan') && parseCents(balance.value, { allowNegative: true });
    if (v) balance.value = centsInput(-v);
    loan = kind.value === 'loan'; label();
  } });
  const balance = moneyInput({ value: a ? centsInput(loan ? -a.balance : a.balance) : '' });
  const balanceField = field('Current Balance', balance, a && !a.closed && 'Changing this adds an adjustment, which isn’t counted as spending.');
  const banks = m.accounts.filter((b) => b.id !== a?.id && b.kind !== 'loan');
  const bank = select([['', 'Choose'], ...banks.map((b) => [b.id, b.name])], a?.bankId || (banks.length === 1 ? banks[0].id : ''));
  const bankField = field('Bank Account It Uses', bank, 'Spending with this card comes out of this account. Changing it affects new entries only.');
  const last4 = input({ inputmode: 'numeric', maxlength: 4, value: a?.last4 || '', placeholder: 'Optional' });
  const last4Field = field('Last 4 Digits', last4);
  const counts = countSwitch(a);
  const closed = h('input', { type: 'checkbox', checked: !!a?.closed, onchange: () => label() });
  const label = () => {
    const debit = kind.value === 'debit';
    balanceField.querySelector('label').textContent = kind.value === 'loan' ? 'Amount You Owe' : 'Current Balance';
    balanceField.hidden = counts.el.hidden = debit || closed.checked; bankField.hidden = last4Field.hidden = !debit || closed.checked;
  };
  label();
  const linked = a && m.debits.some((d) => d.bankId === a.id);
  const ref = sheet({ title: a ? 'Edit Account' : 'Add Account',
    body: [field('Name', name), field('Type', kind), balanceField, bankField, last4Field, counts.el,
      a?.closed && h('label', { class: 'switch' }, h('span', {}, 'Closed', h('small', {}, 'Only keeps its name on old entries')), closed),
      a && !linked && h(
        'div',
        { class: 'field' },
        button('Change to Credit Card', () => { ref.close(); openCard(null, a); }),
        h('p', { class: 'hint' }, 'For a credit card that was added as an account. All its entries move with it.')
      )],
    onSave() {
      if (!name.value.trim()) return 'Enter a name.';
      const rec = { id: a?.id || newId(), name: name.value.trim(), kind: kind.value, openingCents: a?.openingCents || 0, ...(closed.checked && { closed: true }), ...(kind.value !== 'debit' && counts.off() && { uncounted: true }),
        // Its place goes with its group, so a new kind starts at the end of its new one.
        ...(a?.order != null && groupOf(a.kind) === groupOf(kind.value) && { order: a.order }) };
      const done = () => toast(a ? 'Account updated' : 'Account added');
      if (closed.checked) { store.put('accounts', { ...rec, ...(a.bankId && { bankId: a.bankId }) }); done(); return; }
      if (kind.value === 'debit') {
        if (!bank.value) return banks.length ? 'Choose the bank account it uses.' : 'Add the bank account this card uses first.';
        if (!/^(\d{4})?$/.test(last4.value)) return 'Enter exactly 4 digits, or leave it blank.';
        if (linked) return 'Another debit card uses this account. Link that card to a different one first.';
        // Repeating entries carry their bank account too, so later ones come out of the right place.
        const repeats = model().repeats.filter((r) => [r.template.accountId, r.template.toId].includes(rec.id));
        if (repeats.some((r) => !['expense', 'refund'].includes(r.template.type))) return 'A repeating income or transfer uses this account. Stop it first.';
        store.put('accounts', { ...rec, bankId: bank.value, last4: last4.value }, ...repeats.flatMap((r) => ['repeats', { ...r, template: { ...r.template, bankId: bank.value } }]));
        done(); return;
      }
      let v = balance.value.trim() ? parseCents(balance.value, { allowNegative: true }) : a ? null : 0;
      if (v == null) return 'Enter a balance, such as 2500.00.';
      if (kind.value === 'loan' && v) v = -v;
      if (!a) rec.openingCents = v;
      // Unchanged means no adjustment. Otherwise compare with the balance now, as entries may have been added since this opened.
      const fresh = model(); const now = a && v !== a.balance ? [...fresh.accounts, ...fresh.debits, ...fresh.closed].find((x) => x.id === a.id)?.balance ?? a.balance : v;
      const diff = a ? v - now : 0;
      if (diff && a.closed) store.put('accounts', { ...rec, openingCents: a.openingCents + diff });
      else if (diff) store.put('accounts', rec, 'txns', { id: newId(), type: 'adjustment', amountCents: diff, date: fresh.today, accountId: a.id, createdAt: Date.now() });
      else store.put('accounts', rec);
      done();
    },
    onDelete: a && (async () => {
      const ok = await ask(
        `Delete ${a.name}?`,
        linked ? 'A debit card uses it, and will need another bank account. Its entries stay in your history and budget.' : a.uncounted || a.kind === 'debit' || a.closed ? 'Its entries stay in your history and budget.' : 'Its balance disappears from your total. Its entries stay in your history and budget.',
        'Delete Account'
      ) && attempt(() => store.remove('accounts', a.id));
      if (ok) location.hash = 'accounts';
      return ok;
    }),
    deleteLabel: 'Delete Account' });
}
