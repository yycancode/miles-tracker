import test from 'node:test';
import assert from 'node:assert/strict';
import { seedCategories, categoryBook, guessType } from '../public/js/domain/categories.js';
import { ICONS, CHOICES, categoryLook } from '../public/js/icons.js';

test('a category name suggests what it counts as for miles', () => {
  for (const [name, type] of [['🍜 Food', 'dining'], ['Kopi runs', 'dining'], ['NTUC FairPrice', 'groceries'], ['Transport', 'ride'], ['MRT top-ups', 'transit'], ['Mobile phone', 'telco'], ['Household', 'home'], ['Zzz', 'other']]) assert.equal(guessType(name), type, name);
});
test('a category shows its own icon and colour, then its main category’s, then its type’s', () => {
  const make = (extra, sub = {}) => categoryBook([...seedCategories(), { id: 'a', name: 'A', kind: 'expense', parentId: null, milesType: 'petrol', order: 50, ...extra }, { id: 'b', name: 'B', kind: 'expense', parentId: 'a', order: 1, ...sub }]);
  assert.deepEqual(categoryLook('b', make({})), ['petrol', 'red']);
  assert.deepEqual(categoryLook('b', make({ icon: 'pet', tone: 'teal' })), ['pet', 'teal']);
  assert.deepEqual(categoryLook('b', make({ icon: 'pet', tone: 'teal' }, { icon: 'coffee' })), ['coffee', 'teal']);
  // Names this version doesn't know, including ones built into JavaScript, fall back.
  assert.deepEqual(categoryLook('a', make({ icon: 'constructor', tone: 'nope' })), ['petrol', 'red']);
  for (const [id] of CHOICES) assert.ok(Object.hasOwn(ICONS, id), id);
});
