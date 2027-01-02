import { h, sheet, field, input, moneyInput, select, radios, button, attempt } from '../ui.js';
import { model, store, newId } from '../model.js';
import { money, parseCents, centsInput } from '../domain/money.js';
import { shareOut } from '../domain/split.js';

const MODES = [['equal', 'Equally'], ['exact', 'Amounts'], ['shares', 'Shares']];

/** Chooses who shares a bill and how. Calls onDone(split or null, days until the reminder or null). */
export function openSplit({ total, split, ask, onDone }) {
  let mode = split?.mode || 'equal';
  let mineIn = (split?.mine ?? 1) > 0;
  const mineWeight = input({ inputmode: 'numeric', class: 'weight', value: String(split?.mine || 1), 'aria-label': 'My Shares', oninput: () => update() });
  const was = new Map((split?.people || []).map((p) => [p.id, p]));
  const rows = new Map();
  const list = h('ul', { class: 'list' });
  const mineRow = h('li', { class: 'item' });
  const mineValue = h('span', { class: 'num' });
  const message = h('p', { class: 'hint', role: 'status' });
  const newName = input({ placeholder: 'Friend’s name', maxlength: 60, 'aria-label': 'Friend’s name', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } } });
  const chase = select([['', 'Don’t Remind Me'], ['3', 'In 3 Days'], ['7', 'In a Week'], ['14', 'In 2 Weeks'], ['30', 'In a Month']], split ? '' : '7');

  function rowFor(p, on) {
    const old = was.get(p.id);
    rows.set(p.id, { on, p, value: h('span', { class: 'num' }),
      exact: moneyInput({ value: mode === 'exact' ? centsInput(old?.cents) : '', 'aria-label': `${p.name}’s amount`, oninput: () => update() }),
      weight: input({ inputmode: 'numeric', class: 'weight', value: String(old?.weight || 1), 'aria-label': `${p.name}’s shares`, oninput: () => update() }) });
  }
  function add() {
    const name = newName.value.trim(); if (!name) { newName.focus(); return; }
    const same = model().people.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (same) rows.get(same.id).on = true;
    else {
      const p = { id: newId(), name, kind: 'person', openingCents: 0 };
      if (!attempt(() => store.put('accounts', p))) return;
      rowFor(p, true);
    }
    newName.value = ''; draw(); newName.focus();
  }

  const whole = (el) => (/^\d{1,3}$/.test(el.value.trim()) ? Number(el.value) : null);
  /** Returns { split } or { problem }. */
  function read() {
    const chosen = [...rows.values()].filter((r) => r.on);
    if (!chosen.length) return { split: null };
    const people = [];
    for (const r of chosen) {
      if (mode === 'exact') {
        const cents = r.exact.value.trim() ? parseCents(r.exact.value) : 0;
        if (cents == null) return { problem: `Enter a valid amount for ${r.p.name}.` };
        people.push({ id: r.p.id, cents });
      } else {
        const weight = mode === 'equal' ? 1 : whole(r.weight);
        if (weight == null) return { problem: `Enter ${r.p.name}’s shares as a whole number.` };
        people.push({ id: r.p.id, cents: 0, weight });
      }
    }
    const mine = !mineIn ? 0 : mode === 'shares' ? whole(mineWeight) : 1;
    if (mine == null) return { problem: 'Enter your shares as a whole number.' };
    const out = shareOut(total, { mode, mine, people });
    const friends = out.people.reduce((n, p) => n + p.cents, 0);
    if (friends > total) return { problem: `That’s ${money(friends - total)} more than the bill.` };
    if (!friends) return { problem: mode === 'exact' ? 'Enter what at least one friend owes.' : 'Give at least one friend a share.' };
    return { split: out, mine: total - friends };
  }
  function update() {
    const { split: now, mine, problem } = read();
    for (const r of rows.values()) { const c = now?.people.find((p) => p.id === r.p.id)?.cents; r.value.textContent = r.on && c != null ? money(c) : ''; }
    mineValue.textContent = problem ? '' : money(now ? mine : total);
    message.textContent = problem || '';
  }
  const tick = (on, name, change) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: on, onchange: (e) => { change(e.target.checked); draw(); } }), h('span', {}, name));
  function draw() {
    mineRow.replaceChildren(mode === 'exact' ? h('span', { class: 'grow' }, 'Me') : tick(mineIn, 'Me', (v) => { mineIn = v; }), ...(mode === 'shares' && mineIn ? [mineWeight] : []), mineValue);
    list.replaceChildren(
      mineRow,
      ...[...rows.values()].map((r) => h(
        'li',
        { class: 'item' },
        tick(r.on, r.p.name, (v) => { r.on = v; }),
        r.on && mode === 'exact' && r.exact,
        r.on && mode === 'shares' && r.weight,
        mode !== 'exact' && r.value
      ))
    );
    update();
  }

  for (const p of model().people) rowFor(p, was.has(p.id));
  for (const id of was.keys()) if (!rows.has(id)) rowFor({ id, name: 'Deleted friend' }, true);
  sheet({ title: 'Split Bill', saveLabel: 'Done',
    body: h('div', { class: 'stack split' }, h('div', { class: 'between' }, h('span', {}, 'Total'), h('strong', { class: 'num' }, money(total))),
      radios('split-mode', MODES, mode, (v) => { mode = v; draw(); }, 'segmented', 'How to Split'), list, message,
      h('div', { class: 'add-row' }, newName, button('Add', add)),
      ask && field('Remind Me to Ask for It', chase, 'Shows in the app. Nothing is sent to your friends.')),
    onSave() {
      if (newName.value.trim()) { add(); return 'Friend added. Check the split, then choose Done.'; }
      const { split: done, problem } = read();
      if (problem) return problem;
      onDone(done, ask && done && chase.value ? Number(chase.value) : null);
    },
    onDelete: split ? async () => { onDone(null, null); return true; } : null, deleteLabel: 'Don’t Split' });
  draw();
}
