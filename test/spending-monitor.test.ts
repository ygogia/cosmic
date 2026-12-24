import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { checkSpending } from '../src/spending-monitor.ts';

const watch = { id: 'demo-jan-v1', currency: 'INR', limit: 80_000, maxAgeMs: 10 };
const snapshot = (observedAt: number, total = 90_000) => ({ total, observedAt, currency: 'INR' });
function database(t: import('node:test').TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'cosmic-alerts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'demo.sqlite');
}

test('two independent Node processes can record only one warning for the same breach', async t => {
  const file = database(t);
  const program = `
    import { checkSpending } from './src/spending-monitor.ts';
    const [path, watch, snapshot] = JSON.parse(process.argv[1]);
    console.log(checkSpending(path, watch, 10, snapshot).alert);
  `;
  const run = () => promisify(execFile)(process.execPath,
    ['--input-type=module', '-e', program, JSON.stringify([file, watch, snapshot(10)])]);
  const results = await Promise.all([run(), run()]);
  assert.deepEqual(results.map(r => r.stdout.trim()).sort(), ['false', 'true']);
});

test('a persistent alert is written once per episode, even across stale checks', t => {
  const file = database(t);
  const run = (now: number, input?: ReturnType<typeof snapshot>) => checkSpending(file, watch, now, input);
  assert.deepEqual(run(20, snapshot(20)), { status: 'over', alert: true, episode: 1 });
  assert.equal(run(21, snapshot(20)).alert, false);
  assert.equal(run(22).status, 'incomplete');
  assert.equal(run(23, snapshot(19, 0)).status, 'incomplete');
  assert.equal(run(24, snapshot(25, 0)).status, 'incomplete');
  assert.equal(run(40, snapshot(29, 0)).status, 'incomplete');
  assert.equal(run(41, snapshot(41)).alert, false);
  assert.equal(run(42, snapshot(42, watch.limit)).status, 'within');
  assert.deepEqual(run(43, snapshot(43)), { status: 'over', alert: true, episode: 2 });
  const db = new DatabaseSync(file, { readOnly: true });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM spending_alert').get()?.n, 2);
  db.close();
});

test('conflicting snapshots roll back, and separate watch IDs remain independent', t => {
  const file = database(t);
  checkSpending(file, watch, 10, snapshot(10));
  assert.throws(() => checkSpending(file, watch, 10, snapshot(10, 0)), /Conflicting/);
  assert.equal(checkSpending(file, watch, 11, snapshot(11)).alert, false);
  assert.equal(checkSpending(file, { ...watch, id: 'other' }, 11, snapshot(11)).alert, true);
  assert.throws(() => checkSpending(file, watch, 12, { ...snapshot(12), currency: 'USD' }), /snapshot/);
});
