import { h, sheet, field, input, select, button, iconButton, tabs, empty, ask, attempt, toast } from '../ui.js';
import { model, store, newId } from '../model.js';
import { CATEGORIES } from '../presets.js';
import { money } from '../domain/money.js';
import { EVERY, nextRepeat } from '../domain/repeats.js';
import { showDate, isDate, addDays } from '../domain/dates.js';
import { calcCents } from '../domain/calc.js';
import { friendsPart, shareOut } from '../domain/split.js';
import { openTxn } from './txn-form.js';

let kind = 'expense';
export function categories(redraw) {
  const { book } = model();
  const move = (list, i, by) => () => {
    const order = [...list]; [order[i], order[i + by]] = [order[i + by], order[i]];
    attempt(() => store.put(...order.flatMap((c, n) => (c.order === n ? [] : ['categories', { ...c, order: n }]))));
  };
  const row = (c, i, list, sub) => h('li', { class: `item ${sub ? 'sub-item' : ''}` },
    h('button', { type: 'button', class: 'grow plain', onclick: () => openCategory(c) }, c.name, c.hidden && h('small', {}, 'Hidden')),
    iconButton('up', `Move ${c.name} up`, move(list, i, -1), { disabled: i === 0, 'data-key': `up-${c.id}` }), iconButton('down', `Move ${c.name} down`, move(list, i, 1), { disabled: i === list.length - 1, 'data-key': `down-${c.id}` }));
  const top = book.top(kind, true);
  return { title: 'Categories', back: 'more', body: [
    tabs('Kind', [['expense', 'Expenses'], ['income', 'Income']], kind, (v) => { kind = v; redraw(); }, 'switcher'),
    h('ul', { class: 'list' }, top.flatMap((c, i) => { const subs = book.children(c.id, true); return [row(c, i, top, false), ...subs.map((x, n) => row(x, n, subs, true))]; })),
    button('Add category', () => openCategory(null), 'primary')] };
}

function openCategory(c) {
  const m = model(); const { book } = m;
  const type = c?.kind || kind;
  const subs = c ? book.children(c.id, true) : [];
  const name = input({ value: c?.name || '', maxlength: 40 });
  const parent = select([['', 'None, it’s a main category'], ...book.top(type, true).filter((x) => x.id !== c?.id).map((x) => [x.id, x.name])], c?.parentId || '', { onchange: () => { if (parent.value && !c) miles.value = ''; wording(); } });
  const miles = select([['', 'Same as its main category'], ...CATEGORIES.map((x) => [x.id, x.name])], c ? (c.milesType || '') : '');
  const wording = () => { miles.options[0].textContent = parent.value ? 'Same as its main category' : 'Choose one'; };
  wording();
  const hidden = h('input', { type: 'checkbox', checked: !!c?.hidden });
  const used = c && (m.txns.some((t) => t.category === c.id) || m.repeats.some((r) => r.template.category === c.id) || m.favourites.some((f) => f.template.category === c.id));
  sheet({ title: c ? 'Edit category' : type === 'income' ? 'Add income category' : 'Add expense category',
    body: [field('Name', name), subs.length ? null : field('Part of', parent),
      type === 'expense' && field('Counts for miles as', miles, 'Banks give bonuses by type of shop. Pick the closest match.'),
      c && h('label', { class: 'switch' }, h('span', {}, 'Hide when adding entries', h('small', {}, 'Past entries keep it')), hidden)].filter(Boolean),
    onSave() {
      const text = name.value.trim(); if (!text) return 'Enter a name.';
      const parentId = subs.length ? null : parent.value || null;
      const siblings = parentId ? book.children(parentId, true) : book.top(type, true);
      if (siblings.some((x) => x.id !== c?.id && x.name.toLowerCase() === text.toLowerCase())) return 'There’s already a category with this name.';
      if (type === 'expense' && !parentId && !miles.value) return 'Choose what this counts as for miles.';
      const order = c && (c.parentId || null) === parentId ? c.order : siblings.length ? Math.max(...siblings.map((x) => x.order)) + 1 : 0;
      store.put('categories', { id: c?.id || newId(), name: text, kind: type, parentId, order, hidden: hidden.checked, ...(type === 'expense' ? { milesType: miles.value || null } : {}) });
      toast(c ? 'Category updated' : 'Category added');
    },
    onDelete: c && !used && !subs.length && c.id !== 'other' ? async () => await ask(`Delete ${c.name}?`, 'No entries use it. Its budget is removed too.', 'Delete category')
      && attempt(() => { store.remove('categories', c.id); store.remove('budgets', `budget:${c.id}`); }) : null,
    deleteLabel: 'Delete category' });
}

const describe = (t, m) => [t.amountCents ? money(t.amountCents) : 'Amount not set', t.type === 'transfer' ? `${m.name(t.accountId)} to ${m.name(t.toId)}` : m.name(t.accountId)].join(', ');

/** Favourites as a quick list: tap to start an entry from one. */
export function openFavourites() {
  const m = model();
  const ref = sheet({ title: 'Favourites', body: m.favourites.length
    ? [h('ul', { class: 'list' }, m.favourites.map((f) => h('li', {}, h('button', { type: 'button', class: 'item', onclick: () => { ref.close(); openTxn(null, f.template); } }, h('span', { class: 'grow' }, h('strong', {}, f.name), h('small', {}, describe(f.template, m))))))), h('a', { href: '#favourites', onclick: () => ref.close() }, 'Edit favourites')]
    : h('p', {}, 'No favourites yet. While adding an entry, open More options and choose Save as favourite.') });
}
export function favourites() {
  const m = model();
  return { title: 'Favourites', back: 'more', body: m.favourites.length ? h('ul', { class: 'list' }, m.favourites.map((f) => h('li', { class: 'item' }, h('span', { class: 'grow' }, h('strong', {}, f.name), h('small', {}, describe(f.template, m))), button('Edit', () => editFavourite(f), 'small'))))
    : empty('No favourites yet. While adding an entry, open More options and choose Save as favourite.') };
}
function editFavourite(f) {
  const name = input({ value: f.name, maxlength: 60 });
  sheet({ title: 'Edit favourite', body: field('Name', name), onSave() { if (!name.value.trim()) return 'Enter a name.'; store.put('favourites', { ...f, name: name.value.trim() }); },
    onDelete: async () => await ask(`Delete ${f.name}?`, 'Entries you made from it stay.', 'Delete favourite') && attempt(() => store.remove('favourites', f.id)), deleteLabel: 'Delete favourite' });
}

const repeatName = (r, m) => r.template.merchant || (r.template.type === 'transfer' ? `To ${m.name(r.template.toId)}` : m.book.name(r.template.category));
export function repeats() {
  const m = model();
  return { title: 'Repeating entries', back: 'more', body: m.repeats.length ? h('ul', { class: 'list' }, m.repeats.map((r) => h('li', { class: 'item' }, h('span', { class: 'grow' }, h('strong', {}, repeatName(r, m)), h('small', {}, describe(r.template, m)), h('small', {}, `${EVERY.find(([k]) => k === r.every)[1]}, next on ${showDate(nextRepeat(r, m.today))}`)), button('Edit', () => editRepeat(r), 'small'))))
    : empty('Nothing repeats yet. While adding an entry, open More options and choose how often it repeats.') };
}
function editRepeat(r) {
  const m = model();
  const next = nextRepeat(r, m.today);
  const amount = input({ inputmode: 'decimal', value: (r.template.amountCents / 100).toFixed(2) });
  const every = select(EVERY, r.every); const date = input({ type: 'date', value: next, min: addDays(m.today, 1) });
  sheet({ title: repeatName(r, m), body: [field('Amount', amount, 'Applies to new entries only.'), field('How often', every), field('Next date', date)],
    onSave() {
      const amountCents = calcCents(amount.value); if (!(amountCents > 0)) return 'Enter an amount above zero, such as 12.50.';
      if (!isDate(date.value) || date.value <= m.today) return 'Choose a date after today.';
      const split = r.template.split && shareOut(amountCents, r.template.split);
      if (split && friendsPart({ split }) > amountCents) return 'Friends’ shares add up to more than this. Stop this repeat and add a new one with the split you want.';
      // Keep the original start unless the schedule changed, so the 31st stays the 31st.
      const start = date.value === next && every.value === r.every ? r.start : date.value;
      store.put('repeats', { ...r, every: every.value, start, template: { ...r.template, amountCents, ...(split && { split }) } });
    },
    onDelete: async () => await ask('Stop repeating?', 'Entries already added stay.', 'Stop repeating') && attempt(() => store.remove('repeats', r.id)), deleteLabel: 'Stop repeating' });
}
