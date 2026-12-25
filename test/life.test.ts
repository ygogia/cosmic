import test from 'node:test';
import assert from 'node:assert/strict';
import { graph } from '../src/life.ts';
import { assess, revise } from '../src/commitments.ts';
import { fictionalLife, today } from '../examples/life-household.ts';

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

test('a hypothetical delay crosses two thresholds without changing commitments or leave', () => {
  const life = fictionalLife();
  const delayed = revise(life, { id: 'salary', date: '2027-01-12', evidence: 'plan' });
  const later = revise(delayed, { id: 'deposit', date: '2027-01-13', evidence: 'plan' });
  const result = assess(delayed, today);
  assert.equal(result.status, 'checked');
  assert.deepEqual(result.findings.map(f => [f.id, f.reason, f.shortfall]), [
    ['appointment', 'due', undefined], ['pickup', 'handoff', undefined],
    ['fees', 'reserve', 500000], ['deposit', 'gap', 500000]
  ]);
  assert.equal(result.forecast.closing.leave, 1);
  assert.equal(result.forecast.timeline.filter(e => e.id === 'salary').length, 1);
  const alternative = assess(later, today);
  assert.equal(alternative.status, 'checked');
  assert.deepEqual(alternative.findings.map(f => f.reason), ['due', 'handoff', 'reserve']);
  assert.deepEqual(life, fictionalLife());
});

test('only an observed acceptance for the current pickup and collector establishes coverage', () => {
  const life = fictionalLife();
  const g = graph(life);
  const pickup = g.get('pickup', 'handoff');
  const reply = pickup.response!;
  const check = () => {
    const result = assess(life, today);
    assert.equal(result.status, 'checked');
    return result.findings.some(f => f.reason === 'handoff');
  };
  assert.equal(check(), true);
  reply.revision = 2;
  reply.collector = 'alex';
  assert.equal(check(), true);
  reply.collector = 'lee';
  reply.decision = 'decline';
  assert.equal(check(), true);
  reply.decision = 'accept';
  assert.equal(check(), false);
  const revised = revise(life, { id: 'pickup', date: pickup.date, time: '12:30', evidence: 'notice' });
  const result = assess(revised, today);
  assert.equal(result.status, 'checked');
  assert.equal(result.findings.find(f => f.id === pickup.id)?.time, '12:30');
  g.get('reply', 'evidence').basis = 'planned';
  assert.equal(assess(life, today).status, 'incomplete');
});

test('expired, missing and future sources cannot yield reassurance, and a deadline needs evidence', () => {
  const life = fictionalLife();
  const g = graph(life);
  const result = assess(life, '2027-01-04');
  assert.equal(result.status, 'checked');
  assert.equal(result.findings[0].reason, 'overdue');
  g.get('appointment', 'deadline').completedBy = 'plan';
  assert.equal(assess(life, today).status, 'incomplete');
  g.get('appointment', 'deadline').completedBy = 'reminder';
  assert.equal(assess(life, today).status, 'incomplete');
  delete g.get('appointment', 'deadline').completedBy;
  assert.equal(assess(life, '2027-01-08').status, 'incomplete');
  for (const checked of [null, '2027-01-02']) {
    g.get('opening', 'evidence').checked = checked;
    assert.deepEqual(assess(life, today), { status: 'incomplete', asOf: today, sources: ['opening'] });
  }
});
