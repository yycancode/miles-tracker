import test from 'node:test';
import assert from 'node:assert/strict';
import { dayHeading, showDayMonth, showDayNumbers } from '../public/js/domain/dates.js';

test('a day’s heading names its weekday once', () => {
  assert.equal(dayHeading('2026-12-30', '2027-01-05').match(/Wed/g).length, 1);
  assert.match(dayHeading('2026-12-30', '2027-01-05'), /^Wed,? 30 Dec$/);
  assert.equal(dayHeading('2027-01-05', '2027-01-05'), 'Today');
  assert.equal(dayHeading('2027-01-04', '2027-01-05'), 'Yesterday');
});

test('today is shown in numbers, day first', () => {
  assert.equal(showDayNumbers('2027-01-02'), '02/01'); assert.equal(showDayMonth('2027-01-02'), '2 January');
});
