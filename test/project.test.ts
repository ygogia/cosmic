import test from 'node:test';
import assert from 'node:assert/strict';
import { baseline, household, scenarios } from '../examples/household.ts';
import { project } from '../src/project.ts';

test('each overlay preserves all five occurrences and closing balances', () => {
  const original = structuredClone(baseline);
  for (const changes of Object.values(scenarios)) {
    const { closing, timeline } = project(household, baseline, changes);
    assert.deepEqual(closing, { cash: 8_500_000, leave: 1 });
    assert.equal(timeline.length, 5);
  }
  assert.deepEqual(baseline, original);
  assert.ok(project(household, baseline).timeline.every(e => e.margin >= 0));
});

test('delaying salary breaches reserve before cash goes negative', () => {
  const { timeline } = project(household, baseline, scenarios.delayed);
  assert.deepEqual(timeline.filter(e => e.margin < 0).map(e => [e.id, e.date, e.balance]), [
    ['fees', '2027-01-08', 2_500_000], ['deposit', '2027-01-10', -500_000]
  ]);
  assert.equal(timeline[1].margin, -500_000);
});

test('rescheduling deposit preserves the reserve breach but avoids a funding gap', () => {
  const { timeline } = project(household, baseline, scenarios.rescheduled);
  assert.deepEqual(timeline.filter(e => e.margin < 0).map(e => e.id), ['fees']);
  assert.ok(timeline.every(e => e.balance >= 0));
  assert.equal(timeline.find(e => e.id === 'deposit')?.date, '2027-01-13');
});

test('same-day debit precedes salary, regardless of input order', () => {
  for (const entries of [baseline, [...baseline].reverse()]) {
    const result = project(household, entries, { salary: '2027-01-05' });
    assert.equal(result.timeline[0].id, 'emi');
  }
});

test('reject invalid dates, unknown IDs, duplicate entries and unsafe amounts', () => {
  assert.throws(() => project(household, baseline, { fees: '2027-02-29' }), /date/);
  assert.throws(() => project(household, baseline, { missing: '2027-01-05' }), /Unknown/);
  assert.throws(() => project(household, [...baseline, baseline[0]]), /duplicate/);
  for (const delta of [0.1, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => project(household, [{ ...baseline[0], delta }]), /integer/);
  }
});
