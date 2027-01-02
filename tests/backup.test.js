import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyState, mergeStates, parseBackup, serialize, validateState } from '../public/js/backup.js';
import { createStore, backupDue } from '../public/js/store.js';
import { PRESETS } from '../public/js/presets.js';
import { seedCategories } from '../public/js/domain/categories.js';
import { card, txn } from './helpers.js';

const memory = (limit = Infinity) => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k),
    setItem: (k, v) => { if (v.length > limit) throw new Error('quota'); m.set(k, v); } };
};
const state = (...txns) => ({ ...emptyState(), cards: [card('uob-pv')], txns });

test('round trip, and every preset validates', () => {
  const s = { ...state(txn(500)), cards: PRESETS.map((p) => card(p.id, { id: p.id })) };
  assert.deepEqual(parseBackup(serialize(s)).state, s);
});
test('bad backups are rejected', () => {
  assert.throws(() => parseBackup('nope'), /readable/);
  assert.throws(() => parseBackup('{"app":"x"}'), /isn’t a backup/);
  assert.throws(() => validateState({ ...emptyState(), version: 99 }), /newer/);
  assert.throws(() => validateState({ version: 2 }), /missing/);
  for (const bad of [{ amountCents: 1.5 }, { amountCents: '5' }, { date: '2027-13-01' }, { category: '' }, { type: 'x' }]) {
    assert.throws(() => validateState(state(txn(500, bad))), /transaction 1/);
  }
  const t = txn(1); assert.throws(() => validateState(state(t, t)), /transaction 2/);
});
test('cards from before the pay-on setting still load, and bad settings are rejected', () => {
  const withCard = (extra) => ({ ...emptyState(), cards: [card('uob-pv', extra)] });
  assert.equal(validateState(withCard({})).cards.length, 1);
  assert.equal(validateState(withCard({ payOn: 'custom', payDay: 3, payFromId: null })).cards.length, 1);
  for (const bad of [{ payOn: 'never' }, { payOn: 'custom', payDay: null }, { payOn: 'custom', payDay: 32 }]) assert.throws(() => validateState(withCard(bad)), /card 1/);
});
test('accounts and cards can be left out of the totals, and older ones still load', () => {
  const withBoth = (extra) => ({ ...emptyState(), accounts: [{ id: 'a', updatedAt: 1, name: 'A', kind: 'bank', openingCents: 0, ...extra }], cards: [card('uob-pv', extra)] });
  for (const ok of [{}, { uncounted: true }, { uncounted: false }]) assert.deepEqual(validateState(withBoth(ok)), withBoth(ok));
  assert.throws(() => validateState(withBoth({ uncounted: 'yes' })), /account 1/);
  assert.throws(() => validateState({ ...withBoth({ uncounted: 'yes' }), accounts: [] }), /card 1/);
});
test('merge keeps both devices’ entries, newest edits and deletions, in either order', () => {
  const [a, b, c, d] = [txn(1), txn(2), txn(3), txn(4)];
  const mac = state(a, b, c); const phone = state({ ...a, amountCents: 9, updatedAt: 5 }, { id: b.id, deleted: true, updatedAt: 6 }, d);
  const x = mergeStates(mac, phone); const y = mergeStates(phone, mac);
  assert.deepEqual(x.summary, { added: 1, updated: 1, deleted: 1 });
  const key = (s) => s.txns.map((t) => JSON.stringify(t)).sort();
  assert.deepEqual(key(x.state), key(y.state));
  assert.deepEqual(mergeStates(x.state, phone).summary, { added: 0, updated: 0, deleted: 0 });
});
test('store saves, deletes, undoes an import and erases', () => {
  const m = memory(); const s = createStore(m); const t = txn(500);
  s.put('txns', t);
  assert.equal(createStore(m).state.txns[0].amountCents, 500);
  s.replaceAll(emptyState()); assert.equal(s.state.txns.length, 0);
  s.undoImport(); assert.equal(s.state.txns.length, 1); assert.equal(s.canUndo, false);
  s.remove('txns', t.id); assert.equal(s.state.txns[0].deleted, true);
  s.erase(); assert.equal(s.state.txns.length, 0);
});
test('two open tabs don’t overwrite each other', () => {
  const m = memory(); const a = createStore(m); const b = createStore(m);
  a.put('txns', txn(1)); b.put('txns', txn(2));
  assert.equal(b.state.txns.length, 2);
});
test('failed save reports an error and keeps the old state; damaged data is set aside', () => {
  const s = createStore(memory(150));
  assert.throws(() => s.put('txns', txn(1, { note: 'x'.repeat(200) })), /Couldn’t save/);
  assert.equal(s.state.txns.length, 0);
  const m = memory(); m.setItem('mmt.data', '{broken'); const d = createStore(m);
  assert.equal(d.damaged, true); assert.equal(d.damagedText(), '{broken');
});
test('backup reminder', () => {
  const s = { ...state(txn(1, { updatedAt: 2 })), cards: [] }; const DAY = 86400000;
  assert.equal(backupDue(emptyState(), {}, 99 * DAY), false);
  assert.equal(backupDue({ ...s, txns: [], cards: [] }, {}, 99 * DAY), false);
  assert.equal(backupDue(s, {}, 6 * DAY), false);
  assert.equal(backupDue(s, {}, 8 * DAY), true);
  assert.equal(backupDue(s, { lastBackupAt: 3 }, 99 * DAY), false);
});

const V1 = { version: 1, accounts: [{ id: 'a', name: 'Bank', kind: 'bank', openingCents: 5000, updatedAt: 9 }], cards: [card('uob-pv')],
  txns: [txn(999), txn(500, { type: 'income', accountId: 'a', merchant: 'Pay' })], statements: [], budgets: [{ id: 'budget:dining', category: 'dining', limitCents: 100, updatedAt: 9 }] };
test('version 1 data upgrades without changing entries, and the original is kept', () => {
  const before = structuredClone(V1);
  const s = validateState(V1);
  for (const k of ['accounts', 'cards', 'txns', 'budgets']) assert.deepEqual(s[k], before[k]);
  assert.equal(s.version, 5);
  assert.equal(s.categories.find((c) => c.id === 'dining').name, 'Dining');
  assert.deepEqual(V1, before);
  const m = memory(); m.setItem('mmt.data', JSON.stringify(V1));
  createStore(m).put('txns', txn(1));
  assert.deepEqual(JSON.parse(m.getItem('mmt.before-upgrade')), before);
  assert.equal(JSON.parse(m.getItem('mmt.data')).txns.length, 3);
});
const V3 = () => ({ ...emptyState(), version: 3, categories: seedCategories() });
test('a new app has no categories, and an upgrade removes only starting ones nothing uses', () => {
  assert.deepEqual(emptyState().categories, []);
  const s = V3(); s.cards = [card('uob-pv')]; const at = (id) => s.categories.findIndex((c) => c.id === id);
  s.txns = [txn(500, { category: 'dining' }), txn(5, { category: 'petrol', deleted: true })];
  s.budgets = [{ id: 'budget:rent', category: 'rent', limitCents: 100, updatedAt: 9 }];
  s.favourites = [{ id: 'f', name: 'Bus', template: { type: 'expense', accountId: 'c1', category: 'transit', method: 'tap' }, updatedAt: 9 }];
  s.repeats = [{ id: 'r', every: 'month', start: '2027-01-01', template: { type: 'income', amountCents: 5, accountId: 'c1', category: 'salary' }, updatedAt: 9 }];
  s.categories[at('home')] = { ...s.categories[at('home')], name: 'House', updatedAt: 50 };
  s.categories.push({ id: 'vet', name: 'Vet', kind: 'expense', parentId: 'health', order: 1, updatedAt: 50 });
  const before = structuredClone(s); const up = validateState(s);
  assert.deepEqual(up.categories.map((c) => c.id).sort(), ['dining', 'health', 'home', 'rent', 'salary', 'transit', 'vet']);
  for (const k of ['txns', 'cards', 'budgets', 'favourites', 'repeats']) assert.deepEqual(up[k].filter((r) => !r.deleted), before[k].filter((r) => !r.deleted));
  // Once upgraded, nothing more is removed.
  assert.deepEqual(validateState(up), up);
});
test('an upgrade writes the app’s own cap names in capitals, but not names it doesn’t know', () => {
  const s = V3(); const c = structuredClone(card('citi-rewards')); c.rules.caps[0].name = 'Online & fashion'; c.rules.bonuses[0].name = 'My own name'; c.rules.bonuses[1].categories = ['health', 'other'];
  s.cards = [c]; const up = validateState(s).cards[0].rules;
  assert.equal(up.caps[0].name, 'Online & Fashion'); assert.equal(up.bonuses[0].name, 'My own name');
  assert.deepEqual(up.bonuses[1].categories, ['health', 'other', 'beauty']);
});
test('broken older files still give a readable message', () => {
  for (const extra of [{ txns: null }, { categories: [null] }, { cards: [{ id: 'x', rules: 5 }] }, { favourites: [{ id: 'f' }] }]) assert.throws(() => validateState({ ...V3(), ...extra }), /backup is/);
});
test('merging an old backup doesn’t undo category changes', () => {
  const mine = validateState(V1); const i = mine.categories.findIndex((c) => c.id === 'dining');
  mine.categories[i] = { ...mine.categories[i], name: 'Food', updatedAt: 50 };
  const { state: s, summary } = mergeStates(mine, validateState(V1));
  assert.equal(s.categories.find((c) => c.id === 'dining').name, 'Food');
  assert.deepEqual(summary, { added: 0, updated: 0, deleted: 0 });
});
test('favourites and repeats are checked', () => {
  const t = { type: 'expense', amountCents: 500, accountId: 'c1', category: 'dining', method: 'tap' };
  const ok = (extra) => validateState({ ...emptyState(), ...extra });
  ok({ favourites: [{ id: 'f', name: 'Kopi', template: { ...t, amountCents: null }, updatedAt: 5 }], repeats: [{ id: 'r', every: 'month', start: '2027-01-31', template: t, updatedAt: 5 }] });
  ok({ repeats: [{ id: 'r', every: 'month', start: '2027-01-31', after: '2027-02-01', from: 't1', template: t, updatedAt: 5 }] });
  assert.throws(() => ok({ repeats: [{ id: 'r', every: 'month', start: '2027-01-31', after: 'soon', template: t, updatedAt: 5 }] }), /repeating entry 1/);
  assert.throws(() => ok({ repeats: [{ id: 'r', every: 'hour', start: '2027-01-31', template: t, updatedAt: 5 }] }), /repeating entry 1/);
  assert.throws(() => ok({ favourites: [{ id: 'f', name: 'x', template: null, updatedAt: 5 }] }), /favourite 1/);
});
test('generated entries aren’t added twice, and your edit beats a regenerated copy', () => {
  const s = createStore(memory()); const g = { ...txn(500), id: 'rep:r:2027-01-01' };
  s.addGenerated([g]); s.addGenerated([g]); assert.equal(s.state.txns.length, 1);
  s.put('txns', { ...g, amountCents: 700 });
  assert.equal(mergeStates({ ...emptyState(), txns: [{ ...g, updatedAt: 1 }] }, s.state).state.txns[0].amountCents, 700);
  s.remove('txns', g.id); s.addGenerated([g]); assert.equal(s.state.txns[0].deleted, true);
});
/** Storage with a limit on everything together, as in a real browser. */
const small = (limit) => {
  const m = new Map(); const total = () => [...m.values()].reduce((n, v) => n + v.length, 0);
  return { getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k), grow: (n) => { limit = n; },
    setItem: (k, v) => { if (total() - (m.get(k)?.length || 0) + v.length > limit) throw new Error('quota'); m.set(k, v); } };
};
test('an undo copy gives way when a new entry needs the room', () => {
  const m = small(Infinity); const s = createStore(m); s.put('txns', txn(1, { note: 'x'.repeat(1000) })); s.replaceAll(s.state);
  m.grow(m.getItem('mmt.data').length * 2 + 50);
  s.put('txns', txn(2, { note: 'x'.repeat(200) }));
  assert.equal(s.state.txns.length, 2); assert.equal(s.canUndo, false);
});
test('an import that doesn’t fit changes nothing, including the last undo copy', () => {
  const m = small(Infinity); const s = createStore(m); s.put('txns', txn(1)); s.replaceAll(s.state); const undo = m.getItem('mmt.undo');
  s.put('txns', txn(2)); m.grow(m.getItem('mmt.data').length * 3);
  assert.throws(() => s.replaceAll({ ...s.state, txns: [txn(3, { note: 'x'.repeat(20000) })] }), /storage|room/);
  assert.equal(m.getItem('mmt.undo'), undo); assert.equal(s.state.txns.length, 2);
});
test('a copy of damaged data stays available after a restart', () => {
  const m = memory(); m.setItem('mmt.data', '{broken'); createStore(m).put('txns', txn(1)); const s = createStore(m);
  assert.equal(s.damaged, false); assert.equal(s.hasDamaged, true); assert.equal(s.damagedText(), '{broken'); s.erase(); assert.equal(s.hasDamaged, false);
});
test('with no room to copy damaged data, the app opens, won’t save over it, and can still export or erase it', () => {
  const m = small(Infinity); const bad = `{broken${'x'.repeat(20000)}`; m.setItem('mmt.data', bad); m.grow(bad.length + 10); const s = createStore(m);
  assert.equal(s.damaged, true); assert.equal(s.damagedText(), bad);
  assert.throws(() => s.put('txns', txn(1)), /can’t be read/); assert.equal(m.getItem('mmt.data'), bad);
  s.erase(); s.put('txns', txn(1)); assert.equal(s.state.txns.length, 1);
});
test('hand-edited values that would break a screen are refused', () => {
  const load = (patch) => validateState({ ...emptyState(), ...patch });
  const person = (id) => ({ id, name: 'Ben', kind: 'person', openingCents: 0, updatedAt: 1 });
  load({ accounts: [person('ben 😀')] }); assert.throws(() => load({ accounts: [person('p\ud800')] }));
  const split = (weight) => ({ txns: [txn(1000, { split: { mode: 'shares', mine: 1, people: [{ id: 'b', cents: 500, weight }] } })] });
  load(split(1)); assert.throws(() => load(split(0.5)));
  const rep = (id) => ({ repeats: [{ id, every: 'day', start: '2027-01-01', updatedAt: 1, template: { type: 'expense', amountCents: 500, accountId: 'c1', category: 'dining', method: 'tap' } }] });
  load(rep('r'.repeat(100))); assert.throws(() => load(rep('r'.repeat(115))));
});

// Cards keep their own copy of the rules, so a corrected preset has to be carried over to cards added before it.
const V4 = (...cards) => ({ ...emptyState(), version: 4, cards });
const was = (preset, change, extra) => { const c = structuredClone(card(preset, { id: preset, ...extra })); change(c.rules); return c; };
const without = (list, x) => list.filter((y) => y !== x);
const OLD_CARDS = () => [
  was('citi-rewards', (r) => { r.excluded = without(r.excluded, 'transit'); r.bonuses[0].methods = ['online', 'tap', 'card']; }), was('citi-pm', (r) => { r.excluded = without(r.excluded, 'transit'); }),
  was('hsbc-revo', (r) => { r.bonuses[0].categories = ['dining', 'delivery', 'fashion', 'shopping', 'ride', 'travel']; }),
  was('uob-prvi', (r) => { r.monthlyCategories = []; }), was('uob-pv', (r) => { r.bonuses = r.bonuses.filter((b) => b.id !== 'fares'); }),
];
test('cards added before version 3.4 get the corrected rules, and nothing else about them changes', () => {
  const old = V4(...OLD_CARDS()); const before = structuredClone(old); const up = validateState(old);
  assert.deepEqual(old, before); assert.equal(up.version, 5);
  for (const c of up.cards) {
    const now = card(c.presetId).rules; const sorted = (r) => ({ ...r, excluded: [...r.excluded].sort(), bonuses: [...r.bonuses].sort((a, b) => (a.id < b.id ? -1 : 1)) });
    assert.deepEqual(sorted(c.rules), sorted(now), c.presetId);
    const { rules: _, ...rest } = c; const { rules: __, ...was_ } = before.cards.find((x) => x.id === c.id); assert.deepEqual(rest, was_);
  }
});
test('the correction leaves rules you changed yourself, and runs only once', () => {
  const [citi, , hsbc] = OLD_CARDS();
  citi.rules.caps[0].limitCents = 5000; citi.rules.base.local = 7; hsbc.rules.bonuses[0].categories = ['dining', 'delivery'];
  const own = was('custom', (r) => { r.bonuses[0].categories = ['delivery']; });
  const gone = { id: 'x', deleted: true, updatedAt: 3 };
  const up = validateState(V4(citi, hsbc, own, gone));
  assert.equal(up.cards[0].rules.caps[0].limitCents, 5000); assert.equal(up.cards[0].rules.base.local, 7); assert.ok(up.cards[0].rules.excluded.includes('transit'));
  assert.deepEqual(up.cards[1].rules, hsbc.rules); assert.deepEqual(up.cards[2].rules, own.rules); assert.deepEqual(up.cards[3], gone);
  const undone = structuredClone(up); undone.cards[0].rules.excluded = without(undone.cards[0].rules.excluded, 'transit');
  assert.deepEqual(validateState(undone), undone);
});
