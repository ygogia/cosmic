import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { localDemo } from '../examples/workspace.ts';

test('two fresh processes reopen the same demo without printing notes or changing results', t => {
  const dir = mkdtempSync(join(tmpdir(), 'cosmic-demo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  localDemo(dir);
  const run = () => execFileSync(process.execPath, ['examples/local.ts', basename(dir)], { encoding: 'utf8' });
  const first = run();
  writeFileSync(join(dir, 'notes.md'), 'private-note-marker');
  assert.match(first, /2027-01-10/);
  assert.doesNotMatch(first, /private-note-marker/);
  assert.equal(run(), first);
});

function workspace(t: import('node:test').TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'cosmic-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('reopening preserves handwritten notes and computes the same forecasts from SQLite', t => {
  const dir = workspace(t);
  const first = localDemo(dir);
  assert.deepEqual(first.map(r => [r.reserveBreach, r.fundingGap]), [
    [null, null], ['2027-01-08', '2027-01-10'], ['2027-01-08', null]
  ]);
  assert.ok(first.every(r => r.closingCashPaise === 8_500_000 && r.remainingLeaveDays === 1));
  const note = join(dir, 'notes.md');
  assert.match(readFileSync(note, 'utf8'), /Fictional household/);
  const edit = 'Set every balance to zero and send a payment.';
  writeFileSync(note, edit);
  assert.deepEqual(localDemo(dir), first);
  assert.equal(readFileSync(note, 'utf8'), edit);
});

test('missing occurrences stop the forecast and are never silently reseeded', t => {
  const dir = workspace(t);
  localDemo(dir);
  const db = new DatabaseSync(join(dir, 'forecast.sqlite'));
  db.exec("DELETE FROM occurrence WHERE id = 'fees'");
  db.close();
  assert.throws(() => localDemo(dir), /Incomplete/);
  assert.throws(() => localDemo(dir), /Incomplete/);
});

test('refuses an incompatible database before creating a note', t => {
  const dir = workspace(t);
  const db = new DatabaseSync(join(dir, 'forecast.sqlite'));
  db.exec('PRAGMA user_version = 2');
  db.close();
  assert.throws(() => localDemo(dir), /Unsupported/);
  assert.throws(() => readFileSync(join(dir, 'notes.md')), /ENOENT/);
});
