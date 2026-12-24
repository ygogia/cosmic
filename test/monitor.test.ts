import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, dispatch, queue, type Outbox } from '../examples/monitor.ts';
import { covered } from '../src/coverage.ts';

const delayed = evaluate({ scenario: 'delayed', observedAt: 100 }, 101, 10);
const clear = evaluate({ scenario: 'baseline', observedAt: 100 }, 101, 10);

test('schedule and import overlap, then replay after a simulated restart', () => {
  const inbox: string[] = [];
  let state: Outbox = new Map();
  for (const result of [delayed, delayed, delayed, clear, delayed]) {
    const key = queue(state, 'monthly', 'private', result);
    dispatch(state, key, () => true, inbox);
    state = structuredClone(state);
  }
  assert.equal(inbox.length, 2);
  assert.match(inbox[0], /Fictional projection/);
});

test('matching schedule and import collapse before dispatch, different recipients stay separate', () => {
  const state: Outbox = new Map();
  const inbox: string[] = [];
  const keys = ['a', 'a', 'b'].map(id => queue(state, 'monthly', id, delayed));
  for (const key of keys) dispatch(state, key, () => true, inbox);
  assert.equal(inbox.length, 2);
});

test('missing and stale snapshots cannot produce an all-clear', () => {
  const state: Outbox = new Map();
  const inbox: string[] = [];
  for (const snapshot of [undefined, { scenario: 'baseline' as const, observedAt: 10 }]) {
    const key = queue(state, 'monthly', 'private', evaluate(snapshot, 100, 10));
    dispatch(state, key, () => true, inbox);
  }
  assert.equal(inbox.length, 2);
  assert.match(inbox[0], /Missing input/);
  assert.match(inbox[1], /Stale/);
});

test('revocation blocks pending messages on both hosts without cancelling acceptance', () => {
  const state: Outbox = new Map();
  const inbox: string[] = [];
  const pickup = { id: 'pickup', revision: 2, collector: 'adult-1' };
  const acceptance = { ...pickup, decision: 'accept' as const };
  assert.equal(covered(pickup), false);
  assert.equal(covered(pickup, { ...acceptance, revision: 1 }), false);
  assert.equal(covered(pickup, { ...acceptance, collector: 'adult-2' }), false);
  assert.equal(covered(pickup, { ...acceptance, decision: 'decline' }), false);
  const key = queue(state, pickup.id, 'household', { condition: 'changed', text: 'Pickup changed' });
  for (const host of [state, structuredClone(state)]) {
    dispatch(host, key, () => false, inbox);
    dispatch(host, key, () => true, inbox);
  }
  assert.deepEqual(inbox, []);
  assert.equal(covered(pickup, acceptance), true);
});
