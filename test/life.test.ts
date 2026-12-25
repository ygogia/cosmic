import test from 'node:test';
import assert from 'node:assert/strict';
import { graph } from '../src/life.ts';
import { fictionalLife } from '../examples/life-household.ts';

test('trace a salary to school fees through cash, and travel to leave through a shared responsibility', () => {
  const g = graph(fictionalLife());
  assert.deepEqual(g.path('salary', 'fees'), ['salary', 'cash', 'fees']);
  assert.deepEqual(g.path('trip', 'leave'), ['trip', 'travel', 'holiday', 'leave']);
  assert.equal(g.get('collect', 'responsibility').beneficiary, 'sam');
  assert.equal(g.get('collect', 'responsibility').coordinator, 'alex');
  assert.equal(g.get('pickup', 'handoff').collector, 'lee');
  assert.equal(g.get('school', 'arrangement').domain, 'Education');
  assert.equal(g.get('care', 'arrangement').domain, 'Care');
  assert.equal(g.get('home', 'arrangement').domain, 'Housing');
  assert.throws(() => g.path('salary', 'missing'));
});

test('reject duplicate identities, unknown targets, incorrect link types and malformed facts', () => {
  const life = fictionalLife();
  assert.throws(() => graph({ ...life, nodes: [...life.nodes, life.nodes[0]] }), /Duplicate/);
  for (const change of [{ resource: 'missing' }, { evidence: 'cash' }, { date: '2027-02-29' },
    { responsibility: 'school' }, { revision: 0 }, { delta: 1.2 }, { kind: 'grant' }]) {
    const snapshot = fictionalLife();
    Object.assign(graph(snapshot).get('salary', 'movement'), change);
    assert.throws(() => graph(snapshot));
  }
});
