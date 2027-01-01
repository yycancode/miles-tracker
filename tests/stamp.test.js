import test from 'node:test';
import assert from 'node:assert/strict';
import { stamped } from '../scripts/stamp.js';
test('sw.js matches the app files (run `npm run stamp` after changing anything in public/)', () => {
  const { current, next } = stamped();
  assert.equal(current, next);
});
