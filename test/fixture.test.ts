import test from 'node:test';
import assert from 'node:assert/strict';
import { baseline, household } from '../examples/household.ts';

test('synthetic January occurrences have unique IDs, integer units and separate owners', () => {
  assert.equal(new Set(baseline.map(e => e.id)).size, 5);
  assert.notEqual(household.cash.owner, household.leave.owner);
  for (const event of baseline) {
    assert.ok(Number.isSafeInteger(event.delta));
    assert.match(event.date, /^2027-01-\d\d$/);
    assert.equal(household[event.resource].unit, event.id === 'holiday' ? 'days' : 'INR paise');
  }
});
