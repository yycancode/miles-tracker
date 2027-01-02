import { h, icon, tile, sheet, field, input, select, button, iconButton, tabs, empty, ask, attempt, toast } from '../ui.js';
import { model, store, newId } from '../model.js';
import { CATEGORIES } from '../presets.js';
import { CHOICES, COLOURS, categoryLook } from '../icons.js';
import { guessType } from '../domain/categories.js';
import { money } from '../domain/money.js';
import { EVERY, nextRepeat } from '../domain/repeats.js';
import { showDate, isDate, addDays } from '../domain/dates.js';
import { calcCents } from '../domain/calc.js';
import { friendsPart, shareOut } from '../domain/split.js';
import { openTxn } from './txn-form.js';

let kind = 'expense';
let ordering = false; // arrows show only while putting categories in order
export function categories(redraw) {
  const { book } = model();
  const move = (list, i, by) => () => {
    const order = [...list]; [order[i], order[i + by]] = [order[i + by], order[i]];
    attempt(() => store.put(...order.flatMap((c, n) => (c.order === n ? [] : ['categories', { ...c, order: n }]))));
  };
  const row = (c, i, list, sub) => h('li', { class: `item ${sub ? 'sub-item' : ''}` },
    h('button', { type: 'button', class: 'grow plain', onclick: () => openCategory(c) }, tile(categoryLook(c.id, book)), h('span', {}, c.name, c.hidden && h('small', {}, 'Hidden'))),
    ordering && [
      iconButton('up', `Move ${c.name} up`, move(list, i, -1), { disabled: i === 0, 'data-key': `up-${c.id}` }),
      iconButton('down', `Move ${c.name} down`, move(list, i, 1), { disabled: i === list.length - 1, 'data-key': `down-${c.id}` })
    ]);
  const top = book.top(kind, true);
  return { title: 'Categories', back: 'more', actions: book.top(kind, true).length > 1 || ordering ? [button(ordering ? 'Done' : 'Reorder', () => { ordering = !ordering; redraw(); }, 'quiet')] : [], tabs: tabs(
    'Kind',
    [['expense', 'Expenses'], ['income', 'Income']],
    kind,
    (v) => { kind = v; redraw(); }
  ), body: [
    !top.length ? empty(kind === 'income' ? 'No income categories yet.' : 'No categories yet. Add your own, such as Hawker or Groceries.') : h(
      'ul',
      { class: 'list' },
      top.flatMap((c, i) => { const subs = book.children(c.id, true); return [row(c, i, top, false), ...subs.map((x, n) => row(x, n, subs, true))]; })
    ),
    h('div', { class: 'toolbar' }, button('New Category', () => openCategory(null, { wanted: kind }), 'primary'))] };
}

/** Adds or edits a category. `wanted` sets the kind and name for a new one, and `onDone` gets its id. */
export function openCategory(c, { wanted = kind, onDone } = {}) {
  const m = model(); const { book } = m;
  const type = c?.kind || wanted;
  const subs = c ? book.children(c.id, true) : [];
  const picked = { icon: c?.icon || null, tone: c?.tone || null };
  // Until you choose, the picture and miles type follow the name.
  let chosen = !!c;
  const name = input({ value: c?.name || '', maxlength: 40, oninput: () => { if (!chosen && type === 'expense' && !parent.value) miles.value = guessType(name.value); show(); } });
  const parent = select(
    [['', 'None, it’s a main category'], ...book.top(type, true).filter((x) => x.id !== c?.id).map((x) => [x.id, x.name])],
    c?.parentId || '',
    {onchange: () => {
      if (parent.value && !c) miles.value = '';
      if (!parent.value && !miles.value) miles.value = guessType(name.value);
      wording();
      show();
    }}
  );
  const miles = select([['', 'Same as Its Main Category'], ...CATEGORIES.map((x) => [x.id, x.name])], c ? (c.milesType || '') : 'other', { onchange: () => { chosen = true; show(); } });
  const wording = () => { miles.options[0].hidden = !parent.value; };
  wording();
  const preview = h('div', { class: 'preview' });
  /** What it will look like, using the same rules as everywhere else. */
  const look = () => {
    const draft = { id: 'draft', kind: type, parentId: parent.value || null, milesType: type === 'expense' ? miles.value || null : null, ...picked };
    return categoryLook(
      c?.id || 'draft',
      {
        get: (id) => (id === (c?.id || 'draft') ? draft : book.get(id)),
        root: () => parent.value || c?.id || 'draft',
        milesType: () => draft.milesType || book.milesType(parent.value)
      }
    );
  };
  const options = (label, key, list, draw) => h(
    'div',
    { class: `swatches pick-${key}`, role: 'radiogroup', 'aria-label': label },
    list.map(([v, text]) => h(
      'label',
      { title: text },
      h('input', { type: 'radio', name: key, value: v, 'aria-label': text, onchange: () => { picked[key] = v; show(); } }),
      draw(v)
    ))
  );
  const icons = options('Icon', 'icon', CHOICES, (v) => h('span', {}, icon(v)));
  const tones = options('Colour', 'tone', COLOURS, (v) => h('span', { class: `tone-${v}` }));
  function show() {
    const [i, t] = look();
    preview.replaceChildren(tile([i, t], 'big'), h('strong', {}, name.value.trim() || 'New Category'));
    for (const [box, v] of [[icons, i], [tones, t]]) for (const r of box.querySelectorAll('input')) r.checked = r.value === v;
  }
  show();
  const hidden = h('input', { type: 'checkbox', checked: !!c?.hidden });
  const used = c && (m.txns.some((t) => t.category === c.id) || m.repeats.some((r) => r.template.category === c.id) || m.favourites.some((f) => f.template.category === c.id));
  sheet({ title: c ? 'Edit Category' : type === 'income' ? 'New Income Category' : 'New Category',
    body: [preview, field('Name', name), h(
      'div',
      { class: 'field' },
      h('p', { class: 'label' }, 'Colour'),
      tones
    ), h('div', { class: 'field' }, h('p', { class: 'label' }, 'Icon'), icons), subs.length ? null : field('Part Of', parent),
      type === 'expense' && field('Counts for Miles As', miles, 'Banks give bonuses by type of shop. This starts as a guess from the name, so check it.'),
      c && h('label', { class: 'switch' }, h('span', {}, 'Hide When Adding Entries', h('small', {}, 'Past entries keep it')), hidden)].filter(Boolean),
    onSave() {
      const text = name.value.trim(); if (!text) return 'Enter a name.';
      const parentId = subs.length ? null : parent.value || null;
      const siblings = parentId ? book.children(parentId, true) : book.top(type, true);
      if (siblings.some((x) => x.id !== c?.id && x.name.toLowerCase() === text.toLowerCase())) return 'There’s already a category with this name.';
      const order = c && (c.parentId || null) === parentId ? c.order : siblings.length ? Math.max(...siblings.map((x) => x.order)) + 1 : 0;
      const id = c?.id || newId();
      store.put(
        'categories',
        {
          id,
          name: text,
          kind: type,
          parentId,
          order,
          hidden: hidden.checked,
          ...picked,
          ...(type === 'expense' ? { milesType: miles.value || (parentId ? null : 'other') } : {})
        }
      );
      onDone?.(id);
      toast(c ? 'Category updated' : 'Category added');
    },
    onDelete: c && !used && !subs.length ? async () => await ask(`Delete ${c.name}?`, 'No entries use it. Its budget is removed too.', 'Delete Category')
      && attempt(() => { store.remove('categories', c.id); store.remove('budgets', `budget:${c.id}`); }) : null,
    deleteLabel: 'Delete Category' });
}

const describe = (t, m) => [t.amountCents ? money(t.amountCents) : 'Amount not set', t.type === 'transfer' ? `${m.name(t.accountId)} to ${m.name(t.toId)}` : m.name(t.accountId)].join(', ');

/** Favourites as a quick list: tap to start an entry from one. */
export function openFavourites(use = (template) => openTxn(null, template)) {
  const m = model();
  const ref = sheet({ title: 'Favourites', body: m.favourites.length
    ? [
      h(
        'ul',
        { class: 'list' },
        m.favourites.map((f) => h(
          'li',
          {},
          h(
            'button',
            { type: 'button', class: 'item', onclick: () => { ref.close(); use(f.template); } },
            h('span', { class: 'grow' }, h('strong', {}, f.name), h('small', {}, describe(f.template, m)))
          )
        ))
      ),
      h('a', { href: '#favourites', onclick: () => ref.close() }, 'Edit Favourites')
    ]
    : h('p', {}, 'No favourites yet. While adding an entry, tap the button with the date, then Save as Favourite.') });
}
export function favourites() {
  const m = model();
  return { title: 'Favourites', back: 'more', body: m.favourites.length ? h(
    'ul',
    { class: 'list' },
    m.favourites.map((f) => h(
      'li',
      { class: 'item' },
      h('span', { class: 'grow' }, h('strong', {}, f.name), h('small', {}, describe(f.template, m))),
      button('Edit', () => editFavourite(f), 'small')
    ))
  )
    : empty('No favourites yet. While adding an entry, tap the button with the date, then Save as Favourite.') };
}
function editFavourite(f) {
  const name = input({ value: f.name, maxlength: 60 });
  sheet({ title: 'Edit Favourite', body: field('Name', name), onSave() { if (!name.value.trim()) return 'Enter a name.'; store.put('favourites', { ...f, name: name.value.trim() }); },
    onDelete: async () => await ask(`Delete ${f.name}?`, 'Entries you made from it stay.', 'Delete Favourite') && attempt(() => store.remove('favourites', f.id)), deleteLabel: 'Delete Favourite' });
}

const repeatName = (r, m) => r.template.merchant || (r.template.type === 'transfer' ? `To ${m.name(r.template.toId)}` : m.book.name(r.template.category));
export function repeats() {
  const m = model();
  return { title: 'Repeating Entries', back: 'more', body: m.repeats.length ? h(
    'ul',
    { class: 'list' },
    m.repeats.map((r) => h(
      'li',
      { class: 'item' },
      h(
        'span',
        { class: 'grow' },
        h('strong', {}, repeatName(r, m)),
        h('small', {}, describe(r.template, m)),
        h('small', {}, `${EVERY.find(([k]) => k === r.every)[1]}, next on ${showDate(nextRepeat(r, m.today))}`)
      ),
      button('Edit', () => editRepeat(r), 'small')
    ))
  )
    : empty('Nothing repeats yet. While adding or editing an entry, tap the button with the date, then choose how often it repeats.') };
}
function editRepeat(r) {
  const m = model();
  const next = nextRepeat(r, m.today);
  const amount = input({ inputmode: 'decimal', value: (r.template.amountCents / 100).toFixed(2) });
  const every = select(EVERY, r.every); const date = input({ type: 'date', value: next, min: addDays(m.today, 1) });
  sheet({ title: repeatName(r, m), body: [field('Amount', amount, 'Applies to new entries only.'), field('How Often', every), field('Next Date', date)],
    onSave() {
      const amountCents = calcCents(amount.value); if (!(amountCents > 0)) return 'Enter an amount above zero, such as 12.50.';
      if (!isDate(date.value) || date.value <= m.today) return 'Choose a date after today.';
      const split = r.template.split && shareOut(amountCents, r.template.split);
      if (split && friendsPart({ split }) > amountCents) return 'Friends’ shares add up to more than this. Stop this repeat and add a new one with the split you want.';
      // Keep the original start unless the schedule changed, so the 31st stays the 31st.
      const same = date.value === next && every.value === r.every;
      store.put('repeats', { ...r, every: every.value, ...(!same && { start: date.value, after: null }), template: { ...r.template, amountCents, ...(split && { split }) } });
    },
    onDelete: async () => await ask('Stop repeating?', 'Entries already added stay.', 'Stop Repeating') && attempt(() => store.remove('repeats', r.id)), deleteLabel: 'Stop Repeating' });
}
