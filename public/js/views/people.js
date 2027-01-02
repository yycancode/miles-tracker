import { h, icon, sheet, field, input, button, section, ask, attempt, toast } from '../ui.js';
import { model, store, newId } from '../model.js';
import { money } from '../domain/money.js';
import { addDays, isDate, showDate, showDay } from '../domain/dates.js';
import { outstanding, personEffect } from '../domain/split.js';
import { openTxn } from './txn-form.js';
import { dayGroups, title, countSwitch, leftOut, leftOutNote } from './shared.js';

const link = (p) => `#account/${encodeURIComponent(p.id)}`;
const save = ({ balance, ...p }, changes) => store.put('accounts', { ...p, ...changes });

export const personRow = (p) => h('li', {}, h('a', { class: 'item', href: link(p) }, h('span', { class: 'slot', 'aria-hidden': 'true' }, icon('person')), h(
  'span',
  { class: 'grow' },
  h('strong', {}, p.name),
  p.balance > 0 && p.chaseOn && h('small', {}, `Ask on ${showDay(p.chaseOn)}`),
  leftOut(p)
),
  h(
    'span',
    { class: 'right num' },
    h('span', { class: p.uncounted ? 'muted' : p.balance > 0 ? 'in' : p.balance < 0 ? 'out' : 'muted' }, money(Math.abs(p.balance))),
    h('small', {}, p.balance > 0 ? 'Owes you' : p.balance < 0 ? 'You owe' : 'Settled')
  )));

/** Friends whose reminder date has come, shown above your transactions. */
export const chaseNotices = (m) => m.people.filter((p) => p.balance > 0 && p.chaseOn && p.chaseOn <= m.today)
  .map((p) => h('div', { class: 'notice' }, h('a', { class: 'grow', href: link(p) }, `${p.name} owes you ${money(p.balance)}`), button('Remind', () => remind(p), 'small')));

/** Opens the share sheet with a message to send. Falls back to copying it. */
async function remind(p) {
  const m = model();
  const items = outstanding(p.id, m.txns).filter((i) => i.t.split);
  const what = items.length && items.length <= 3 ? ` for ${items.map((i) => `${title(i.t, m)} on ${showDay(i.t.date)}`).join(', ')}` : '';
  const text = `Hi ${p.name}, a quick reminder about ${money(p.balance)}${what}. Thanks!`;
  try {
    if (navigator.share) await navigator.share({ text }); else { await navigator.clipboard.writeText(text); toast('Message copied. Paste it into a chat.'); }
  } catch (e) { if (e.name !== 'AbortError') toast('The message couldn’t be shared. Try again.'); return; }
  if (p.chaseOn && p.chaseOn <= m.today && attempt(() => save(p, { chaseOn: addDays(m.today, 7) })) && navigator.share) toast('You’ll be reminded again in a week.');
}

export function personPage(p) {
  const m = model();
  const own = m.accounts[0]?.id;
  const list = m.txns.filter((t) => personEffect(p.id, t));
  const open = p.balance > 0 ? outstanding(p.id, m.txns) : [];
  return { title: p.name, back: 'accounts', actions: [button('Edit', () => openPerson(p), 'quiet')], body: [
    h('div', { class: 'lead' }, h('p', { class: 'muted' }, p.balance > 0 ? 'Owes You' : p.balance < 0 ? 'You Owe' : 'Settled'), h('p', { class: 'figure num' }, money(Math.abs(p.balance))), leftOutNote(p)),
    h('div', { class: 'toolbar' },
      p.balance > 0 && [button('Remind', () => remind(p), 'primary'), button('Record Repayment', () => openTxn(null, { type: 'transfer', accountId: p.id, toId: own, amountCents: p.balance })),
        button('Write Off', () => openTxn(null, { type: 'expense', accountId: p.id, amountCents: p.balance, category: 'other', merchant: `Not repaid by ${p.name}`.slice(0, 100) }))],
      p.balance < 0 && button('Pay Back', () => openTxn(null, { type: 'transfer', accountId: own, toId: p.id, amountCents: -p.balance }), 'primary'),
      button('They Paid for Me', () => openTxn(null, { type: 'expense', accountId: p.id }))),
    p.balance > 0 && p.chaseOn && h('p', { class: 'muted' }, `You’ll be reminded on ${showDate(p.chaseOn)}.`),
    open.length > 0 && section(
      'Still to Be Repaid',
      null,
      h(
        'ul',
        { class: 'list' },
        open.map(({ t, cents }) => h(
          'li',
          { class: 'item' },
          h('span', { class: 'grow' }, h('strong', {}, title(t, m)), h('small', {}, showDate(t.date))),
          h('span', { class: 'num' }, money(cents))
        ))
      )
    ),
    list.length ? section(
      'History',
      null,
      h('div', { class: 'ledger' }, dayGroups(list, m, { withMonth: true, forId: p.id }))
    ) : h('p', { class: 'muted' }, 'Nothing shared yet. Split an expense to add one.')] };
}

export function openPerson(p) {
  const name = input({ value: p?.name || '', maxlength: 60 });
  const chase = input({ type: 'date', value: p?.chaseOn || '' }); const counts = countSwitch(p);
  sheet({ title: p ? 'Edit Friend' : 'Add Friend', body: [field('Name', name), p && field('Remind Me to Ask On', chase, 'Shows in the app while they owe you. Leave blank for no reminder.'), counts.el],
    onSave() {
      const text = name.value.trim(); if (!text) return 'Enter a name.';
      if (model().people.some((x) => x.id !== p?.id && x.name.toLowerCase() === text.toLowerCase())) return 'You already have a friend with this name.';
      if (chase.value && !isDate(chase.value)) return 'Choose a valid date.';
      if (p) save(p, { name: text, chaseOn: chase.value || null, uncounted: counts.off() }); else store.put('accounts', { id: newId(), name: text, kind: 'person', openingCents: 0, ...(counts.off() && { uncounted: true }) });
      toast(p ? 'Friend updated' : 'Friend added');
    },
    onDelete: p && (async () => {
      const m = model();
      if (p.balance) { toast('Settle or write off the balance first.'); return false; }
      const uses = (t) => t.accountId === p.id || t.toId === p.id || t.split?.people.some((x) => x.id === p.id);
      if (m.repeats.some((r) => uses(r.template))) { toast('A repeating entry uses this friend. Stop it first.'); return false; }
      const ok = await ask(`Delete ${p.name}?`, 'Past entries stay in your history.', 'Delete Friend') && attempt(() => store.remove('accounts', p.id));
      if (ok) location.hash = 'accounts'; return ok;
    }), deleteLabel: 'Delete Friend' });
}
