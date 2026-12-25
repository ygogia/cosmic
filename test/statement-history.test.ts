import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createFinanceWorkspace, readLedger, saveLedger } from '../adapters/finance-workspace.ts';
import { importBatch, importHistory } from '../adapters/statement-history.ts';
import { confirmRules } from '../adapters/classifications.ts';
import { spendingHistory } from '../adapters/finance-reports.ts';
import { current, confirmed, header, january, february, march } from '../examples/statements.ts';

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'cosmic-import-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'statements.sqlite');
  createFinanceWorkspace(file);
  saveLedger(file, current, []);
  return file;
}

const program = `
  import { importBatch, importHistory } from './adapters/statement-history.ts';
  import { current, january, february, march } from './examples/statements.ts';
  import { DatabaseSync } from 'node:sqlite';
  const file = process.argv[1];
`;
function run(file: string, code: string) {
  return promisify(execFile)(process.execPath, ['--input-type=module', '-e', program + code, file]);
}

test('overlapping sources link to shared postings, replays preserve dates and independent purchases', async t => {
  const file = setup(t);
  const overlap = { ...march, start: february.start,
    csv: header + '2027-02-02,P3,Market,-800\n2027-03-01,P4,Travel,-300' };
  for (const input of [january, february, march, overlap]) {
    assert.equal(importBatch(file, input).status, 'accepted');
  }
  const history = importHistory(file, current.id);
  await run(file, 'for (const s of [january, february, march]) importBatch(file, s)');
  assert.deepEqual(importHistory(file, current.id), history);
  assert.throws(() => importBatch(file, { ...january, end: march.end }), /scope/);
  const book = readLedger(file, current.id);
  assert.equal(book.closing, 800_000);
  assert.equal(book.postings.length, 5);
  const db = new DatabaseSync(file, { readOnly: true });
  assert.equal(db.prepare('SELECT count(*) AS n FROM evidence').get()?.n, 7);
  db.close();
  importBatch(file, { ...march, csv: march.csv + '\n2027-03-01,P5,Travel,-300' });
  assert.equal(readLedger(file, current.id).closing, 770_000);
});

test('two processes accept the same batch once', async t => {
  const file = setup(t);
  const start = () => run(file, 'console.log(JSON.stringify(importBatch(file, january)))');
  const [a, b] = await Promise.all([start(), start()]);
  assert.equal(a.stdout, b.stdout);
  assert.equal(importHistory(file, current.id).length, 1);
  assert.equal(readLedger(file, current.id).postings.length, 2);
});

test('forced exit at ledger commit leaves only a pending attempt that can resume', async t => {
  const file = setup(t);
  const crash = spawnSync(process.execPath, ['--input-type=module', '-e', program + `
    const exec = DatabaseSync.prototype.exec;
    DatabaseSync.prototype.exec = function(sql) {
      if (sql === 'COMMIT' && this.prepare('SELECT 1 FROM posting').get()) process.exit(42);
      return exec.call(this, sql);
    };
    importBatch(file, january);
  `, file]);
  assert.equal(crash.status, 42);
  const [prior] = importHistory(file, current.id);
  assert.equal(prior.status, 'pending');
  assert.equal(prior.acceptedAt, null);
  assert.equal(readLedger(file, current.id).postings.length, 0);
  await run(file, 'importBatch(file, january)');
  assert.deepEqual(importHistory(file, current.id).map(a => [a.id, a.status]), [[prior.id, 'accepted']]);
  assert.equal(readLedger(file, current.id).closing, 890_000);
});

test('failed imports expose safe diagnostics across restarts and require explicit full-period correction', async t => {
  const file = setup(t);
  const good = importBatch(file, january);
  for (const [row, issue] of [
    ['2027-01-02,P1,private-marker,-1', 'Conflicting reference'],
    ['2027-01-32,P3,private-marker,-2', 'Invalid statement row at line 3'],
    ['2027-02-01,P3,private-marker,-2', 'Outside statement period']
  ]) {
    const csv = header + '2027-01-08,X,New,-5\n' + row;
    const failed = importBatch(file, { ...january, csv });
    assert.equal(failed.status, 'failed');
    assert.equal(failed.issue, issue);
    assert.equal(failed.acceptedAt, null);
    assert.throws(() => importBatch(file, { ...january, end: '2027-01-08',
      csv: header + '2027-01-08,X,New,-5' }, failed.id), /replacement/);
  }
  const { stdout } = await run(file, 'console.log(JSON.stringify(importHistory(file, current.id)))');
  assert.doesNotMatch(stdout, /private-marker/);
  const history = JSON.parse(stdout);
  assert.equal(history.length, 4);
  assert.deepEqual(history[0], { ...good });
  assert.equal(readLedger(file, current.id).closing, 890_000);
  const correction = importBatch(file, { ...january, csv: january.csv + '\n2027-01-08,X,New,-5' }, history[1].id);
  assert.equal(correction.status, 'accepted');
  assert.equal(importHistory(file, current.id)[1].replacedBy, correction.id);
  assert.equal(readLedger(file, current.id).closing, 889_500);
});

test('an accepted replay cannot clear a newer failure or claim another correction', t => {
  const file = setup(t);
  confirmRules(file, current.id, confirmed);
  const report = () => spendingHistory(file, current.id, confirmed.version, '2027-01', '2027-01');
  const older = importBatch(file, january);
  const corrected = { ...january, csv: january.csv + '\n2027-01-10,P3,Extra,-50' };
  const failure = importBatch(file, { ...corrected, csv: corrected.csv + '\nbad' });
  assert.equal(report().status, 'incomplete');
  assert.throws(() => importBatch(file, january, failure.id), /replacement/);
  assert.deepEqual(importHistory(file, current.id), [older, failure]);
  assert.equal(report().status, 'incomplete');
  const accepted = importBatch(file, corrected, failure.id);
  assert.equal(accepted.status, 'accepted');
  assert.deepEqual(importBatch(file, corrected, failure.id), accepted);
  const fixed = report();
  assert.equal(fixed.status, 'declared');
  assert.equal(fixed.months[0].total, 115000);
  const later = importBatch(file, { ...january, csv: header + 'bad' });
  assert.throws(() => importBatch(file, corrected, later.id), /replacement/);
  assert.equal(report().status, 'incomplete');
});

test('a failed parser choice can be corrected explicitly with identical bytes', t => {
  const file = setup(t);
  const wrong = { ...january, format: 'india' as const };
  const failed = importBatch(file, wrong);
  assert.equal(failed.status, 'failed');
  assert.throws(() => importBatch(file, january), /scope/);
  assert.throws(() => importBatch(file, { ...january, end: march.end }, failed.id), /scope|replacement/);
  const corrected = importBatch(file, january, failed.id);
  assert.equal(corrected.status, 'accepted');
  assert.notEqual(corrected.id, failed.id);
  assert.deepEqual(importBatch(file, january), corrected);
  assert.deepEqual(importBatch(file, january, failed.id), corrected);
  assert.deepEqual(importHistory(file, current.id).map(a => [a.format, a.status, a.replacedBy]), [
    ['india', 'superseded', corrected.id], ['signed', 'accepted', null]
  ]);
  assert.throws(() => importBatch(file, { ...january, end: march.end }), /scope/);
  const book = readLedger(file, current.id);
  assert.equal(book.postings.length, 2);
  assert.equal(book.closing, 890000);
});

test('a temporary commit error leaves the same attempt pending for a clean retry', async t => {
  const file = setup(t);
  await run(file, `
    import assert from 'node:assert/strict';
    const exec = DatabaseSync.prototype.exec;
    DatabaseSync.prototype.exec = function(sql) {
      if (sql === 'COMMIT' && this.prepare('SELECT 1 FROM posting').get()) throw Error('private-marker');
      return exec.call(this, sql);
    };
    assert.throws(() => importBatch(file, january), { message: 'Statement import interrupted' });
  `);
  const [pending] = importHistory(file, current.id);
  assert.equal(pending.status, 'pending');
  assert.equal(pending.issue, null);
  assert.equal(readLedger(file, current.id).postings.length, 0);
  const accepted = importBatch(file, january);
  assert.equal(accepted.status, 'accepted');
  assert.equal(accepted.id, pending.id);
  assert.deepEqual(importBatch(file, january), accepted);
  assert.equal(importHistory(file, current.id).length, 1);
  assert.equal(readLedger(file, current.id).postings.length, 2);
});

test('failed corrections stay unresolved until the latest attempt is corrected', t => {
  const file = setup(t);
  const first = importBatch(file, { ...january, csv: header + 'bad' });
  const second = importBatch(file, { ...january, csv: header + 'still bad' }, first.id);
  assert.deepEqual(importHistory(file, current.id).map(a => a.status), ['failed', 'failed']);
  assert.throws(() => importBatch(file, january, first.id), /replacement/);
  const fixed = importBatch(file, january, second.id);
  assert.deepEqual(importHistory(file, current.id).map(a => [a.status, a.corrects, a.replacedBy]), [
    ['superseded', null, fixed.id], ['superseded', first.id, fixed.id], ['accepted', second.id, null]
  ]);
});
