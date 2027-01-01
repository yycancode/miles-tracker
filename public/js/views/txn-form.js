import { h, sheet, field, input, moneyInput, select, radios, toast, ask, attempt } from '../ui.js';
import { model, store, newId } from '../model.js';
import { CATEGORIES, METHODS } from '../presets.js';
import { previewMiles, wholeMiles } from '../domain/miles.js';
import { parseCents, centsInput, count, money } from '../domain/money.js';
import { isDate } from '../domain/dates.js';

const TYPES = [['expense', 'Expense'], ['income', 'Income'], ['transfer', 'Transfer'], ['refund', 'Refund']];

/** Add or edit a transaction. `preset` pre-fills a new one, such as a statement payment. */
export function openTxn(existing, preset = {}) {
  const m = model();
  if (!m.accounts.length && !m.cards.length) { toast('Add a card or an account first.'); return; }
  const last = store.meta;
  const known = (id) => m.cards.some((c) => c.id === id) || m.accounts.some((a) => a.id === id);
  const t = {
    id: newId(), type: 'expense', amountCents: null, date: m.today, postDate: null, merchant: '', note: '',
    category: 'dining', method: last.method || 'tap', foreign: false, milesMode: 'auto', milesExact: null,
    accountId: known(last.accountId) ? last.accountId : (m.cards[0] || m.accounts[0]).id,
    toId: null, statementId: null, createdAt: Date.now(), ...preset, ...existing,
  };
  if (t.type === 'adjustment') return openAdjustment(t);
  const body = h('div', { class: 'stack' });
  const amount = moneyInput({ class: 'amount', value: centsInput(t.amountCents), 'aria-label': 'Amount in Singapore dollars', oninput: () => drawPay() });
  const merchant = input({ value: t.merchant || '', maxlength: 100 });
  const date = input({ type: 'date', value: t.date, onchange: () => drawPay() });
  const post = input({ type: 'date', value: t.postDate || '', onchange: () => drawPay() });
  const note = input({ value: t.note || '', maxlength: 300 });
  const exact = input({ inputmode: 'numeric', value: t.milesExact ?? '' });
  const exactField = field('Miles earned', exact);
  const pay = h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Paid with' });
  const accountOptions = m.accounts.map((a) => [a.id, `${a.name} (${money(a.balance)})`]);

  const draft = () => ({ ...t, amountCents: parseCents(amount.value) || 0, date: isDate(date.value) ? date.value : t.date, postDate: isDate(post.value) ? post.value : null });
  function choice(id, name, detail, value) {
    return h('label', { class: 'choice' },
      h('input', { type: 'radio', name: 'pay', value: id, checked: t.accountId === id, onchange: () => { t.accountId = id; } }),
      h('span', { class: 'grow' }, h('strong', {}, name), detail && h('small', {}, detail)), value && h('span', { class: 'num' }, value));
  }
  function drawPay() {
    if (t.type !== 'expense' && t.type !== 'refund') return;
    const d = draft();
    const ranked = m.cards.map((c) => {
      const mine = t.milesMode === 'exact' ? { miles: 0, label: '' } : previewMiles(c, m.txns, d);
      return { c, e: mine, miles: Math.abs(wholeMiles(mine.miles)) };
    });
    if (d.amountCents) ranked.sort((a, b) => b.miles - a.miles);
    pay.replaceChildren(
      ...ranked.map(({ c, e, miles }) => choice(c.id, c.name, d.amountCents ? e.label : c.last4 && `Ending ${c.last4}`, d.amountCents && t.milesMode !== 'exact' ? `${count(miles)} miles` : null)),
      ...m.accounts.map((a) => choice(a.id, a.name, null, money(a.balance))));
  }
  function draw() {
    const spend = t.type === 'expense' || t.type === 'refund';
    exactField.hidden = t.milesMode !== 'exact';
    const parts = [radios('type', TYPES, t.type, (v) => { t.type = v; draw(); }, 'segmented', 'Type'),
      h('div', { class: 'amount-row' }, h('span', { 'aria-hidden': 'true' }, 'S$'), amount)];
    if (spend) {
      const category = select(CATEGORIES.map((c) => [c.id, c.name]), t.category, { onchange: (e) => { t.category = e.target.value; drawPay(); } });
      parts.push(
        h('div', { class: 'cols' }, field('Merchant', merchant), field('Category', category)),
        h('div', { class: 'field' }, h('span', { class: 'label' }, 'How you paid'), radios('method', METHODS.map((x) => [x.id, x.name]), t.method, (v) => { t.method = v; drawPay(); }, 'segmented', 'How you paid')),
        h('label', { class: 'switch' }, h('span', {}, 'Foreign currency', h('small', {}, 'Enter the amount billed in Singapore dollars')),
          h('input', { type: 'checkbox', checked: t.foreign, onchange: (e) => { t.foreign = e.target.checked; drawPay(); } })),
        h('div', { class: 'field' }, h('span', { class: 'label' }, t.type === 'refund' ? 'Refunded to' : 'Paid with'), pay),
        field('Date', date),
        h('details', { open: !!(t.postDate || t.note || t.milesMode !== 'auto') }, h('summary', {}, 'More options'),
          field('Posting date', post, 'The date on your bank statement, if it’s different.'),
          field('Miles', select([['auto', 'Work it out'], ['bonus', 'Always bonus rate'], ['base', 'Base rate only'], ['none', 'Earns nothing'], ['exact', 'Enter exact miles']], t.milesMode,
            { onchange: (e) => { t.milesMode = e.target.value; exactField.hidden = t.milesMode !== 'exact'; drawPay(); } })),
          exactField, field('Note', note)));
    } else if (!m.accounts.length) {
      parts.push(h('p', { class: 'hint' }, 'Add a bank, cash or e-wallet account first.'));
    } else {
      const from = select(accountOptions, m.accounts.some((a) => a.id === t.accountId) ? t.accountId : m.accounts[0].id, { onchange: (e) => { t.accountId = e.target.value; } });
      t.accountId = from.value;
      if (t.type === 'transfer') {
        const targets = [...m.cards.map((c) => [c.id, `${c.name} (owed ${money(c.owed)})`]), ...accountOptions];
        const to = select(targets, targets.some(([id]) => id === t.toId) ? t.toId : targets[0][0], { onchange: (e) => { t.toId = e.target.value; t.statementId = null; } });
        t.toId = to.value;
        parts.push(field('From', from), field('To', to, 'Choose a card to record a bill payment.'));
      } else parts.push(field('Into', from), field('From', merchant));
      parts.push(field('Date', date), field('Note', note));
    }
    body.replaceChildren(...parts);
    drawPay();
  }
  draw();

  sheet({
    title: existing ? 'Edit entry' : t.statementId ? 'Pay statement' : 'Add entry', body,
    onSave() {
      const amountCents = parseCents(amount.value);
      if (!amountCents) return 'Enter an amount above zero, such as 12.50.';
      if (!isDate(date.value)) return 'Choose a date.';
      const spend = t.type === 'expense' || t.type === 'refund';
      if (!spend && !m.accounts.length) return 'Add a bank, cash or e-wallet account first.';
      if (!known(t.accountId)) return 'Choose how this was paid.';
      if (t.type === 'transfer' && t.accountId === t.toId) return 'Choose two different accounts.';
      const rec = { id: t.id, type: t.type, amountCents, date: date.value, accountId: t.accountId, note: note.value.trim(), createdAt: t.createdAt };
      if (spend) {
        if (post.value && (!isDate(post.value) || post.value < date.value)) return 'The posting date can’t be before the purchase date.';
        let milesExact = null;
        if (t.milesMode === 'exact') {
          if (!/^\d{1,6}$/.test(exact.value.trim())) return 'Enter the miles as a whole number.';
          milesExact = Number(exact.value);
        }
        Object.assign(rec, { merchant: merchant.value.trim(), category: t.category, method: t.method, foreign: t.foreign, postDate: post.value && post.value !== date.value ? post.value : null, milesMode: t.milesMode, milesExact });
      } else if (t.type === 'transfer') Object.assign(rec, { toId: t.toId, statementId: t.statementId });
      else rec.merchant = merchant.value.trim();
      store.put('txns', rec);
      if (spend) store.setMeta({ accountId: t.accountId, method: t.method });
      toast(existing ? 'Entry updated' : 'Entry saved');
    },
    onDelete: existing && (() => remove(t)),
  });
  if (!existing && !preset.amountCents) amount.focus();
}

async function remove(t) {
  return await ask('Delete this entry?', 'Balances, caps and miles will be recalculated.', 'Delete') && attempt(() => store.remove('txns', t.id));
}
function openAdjustment(t) {
  sheet({ title: 'Balance adjustment', body: h('p', {}, `${money(t.amountCents)} on ${model().name(t.accountId)}. Delete it to go back to the calculated balance.`), onDelete: () => remove(t) });
}
/** Pre-fills a transfer that pays off one statement. */
export const payPreset = (card, s) => ({ type: 'transfer', toId: card.id, statementId: s.id, amountCents: s.remainingCents, accountId: (model().accounts.find((a) => a.id === card.payFromId) || model().accounts[0])?.id });
