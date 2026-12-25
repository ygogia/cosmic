import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { graph } from '../src/life.ts';
import { transition, type Authority, type Action } from '../src/delegation.ts';
import { createLife, readLife, saveLife } from '../storage/life.ts';
import { simulate, watchStatus } from '../storage/watch.ts';
import { today, fictionalLife } from '../examples/life-household.ts';

const session = { caller: 'alex', destination: 'private', private: true };
const grant = { id: 'demo', owner: 'alex', destination: 'private', through: '2027-01-31',
  readLife: true, releaseSummary: true, runChecks: true, manageWatch: true };
const auth = () => ({ session, grant });
const morning = today + 'T08:00';
const trigger = { trigger: 'schedule', event: 'first' } as const;
const load = () => ({ version: 1, life: fictionalLife() });
const proposal = transition(undefined, 'propose', morning, auth, load);
const active = transition(proposal, 'accept', morning, auth, load);
const queued = transition(active, trigger, morning, auth, load);

test('a suggestion is inactive, and rights for managing, reading, releasing and running are distinct', () => {
  let reads = 0;
  const source = () => { reads++; return load(); };
  assert.throws(() => transition(proposal, trigger, morning, auth, source), /inactive/);
  assert.throws(() => transition(proposal, 'accept', morning,
    () => ({ session, grant: { ...grant, manageWatch: false } }), source), /denied/);
  for (const change of [{ readLife: false }, { releaseSummary: false }, { runChecks: false }, { owner: 'lee' },
    { id: 'different' }, { destination: 'shared' }, { through: '2026-12-31' }]) {
    assert.throws(() => transition(active, trigger, morning, () => ({ session, grant: { ...grant, ...change } }), source));
  }
  assert.throws(() => transition(active, trigger, morning, () => ({ session: { ...session, private: false }, grant }), source));
  assert.equal(reads, 0);
});

test('queued delivery is blocked by pause, removal, revocation, expiry and permission changes', () => {
  for (const action of ['pause', 'remove', 'revoke'] as const) {
    const stopped = transition(queued, action, morning, () => ({ session }), load);
    assert.equal(stopped.pending, undefined);
    assert.throws(() => transition(stopped, 'dispatch', morning, auth, load));
    if (action === 'pause') {
      assert.equal(transition(stopped, 'resume', morning, auth, load).status, 'active');
    }
  }
  assert.throws(() => transition(queued, 'dispatch', '2027-02-01T09:00', auth, load));
  let current: Authority = auth();
  assert.throws(() => transition(queued, 'dispatch', morning, () => current, () => {
    current = { session };
    return load();
  }), /denied/);
  assert.deepEqual(queued.inbox, []);
  assert.equal(transition(queued, 'dispatch', morning, auth, () => ({ ...load(), version: 2 })).inbox.length, 0);
});

test('quiet hours, overlapping events, restart, stale data and recovery produce one receipt per episode', t => {
  const dir = mkdtempSync(join(tmpdir(), 'cosmic-watch-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  createLife(dir, fictionalLife());
  const run = (action: Action, at = morning) => simulate(dir, action, at, auth);
  const status = () => watchStatus(dir, today, auth())!;
  for (const action of ['propose', 'accept', trigger, trigger, { trigger: 'change', event: 'second' }, 'dispatch'] as const) {
    run(action, today + 'T07:00');
  }
  assert.equal(status().checks, 2);
  assert.equal(status().queued, true);
  assert.equal(status().alerts, 0);
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { simulate } from './storage/watch.ts';
    simulate(process.argv[1], 'dispatch', process.argv[2], () => JSON.parse(process.argv[3]));
  `, dir, morning, JSON.stringify(auth())]);
  run('dispatch');
  assert.equal(status().alerts, 1);
  const { life } = readLife(dir);
  const g = graph(life);
  g.get('notice', 'evidence').checked = null;
  saveLife(dir, 1, life);
  run({ ...trigger, event: 'missing' });
  assert.equal(status().outcome, 'incomplete');
  g.get('notice', 'evidence').checked = today;
  saveLife(dir, 2, life);
  run({ ...trigger, event: 'restored' });
  assert.equal(status().outcome, 'unchanged');
  g.get('pickup', 'handoff').response!.revision = 2;
  life.nodes.push({ kind: 'evidence', id: 'confirmation', label: 'Appointment confirmation',
    checked: today, validThrough: '2027-01-07', basis: 'observed', completion: { event: 'appointment', revision: 1 } });
  g.get('appointment', 'deadline').completedBy = 'confirmation';
  saveLife(dir, 3, life);
  run({ ...trigger, event: 'recovery' });
  assert.equal(status().outcome, 'clear');
  g.get('pickup', 'handoff').response!.decision = 'decline';
  saveLife(dir, 4, life);
  run({ ...trigger, event: 'declined' });
  run('dispatch');
  assert.equal(status().alerts, 2);
});
