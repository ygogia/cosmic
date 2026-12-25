import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFinanceWorkspace, readLedger, saveLedger } from '../adapters/finance-workspace.ts';
import { confirmRules, readRules } from '../adapters/classifications.ts';
import { importBatch } from '../adapters/statement-history.ts';
import { confirmed, current, january, february, header } from '../examples/statements.ts';
import { expenditure, type Classification } from '../src/finance.ts';

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'cosmic-rules-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'finance.sqlite');
  createFinanceWorkspace(file);
  saveLedger(file, current, []);
  importBatch(file, january);
  return file;
}

function report(file: string, id: string, version: string, period = january) {
  const { account, postings } = readLedger(file, id);
  return expenditure(account, postings, period.start, period.end, readRules(file, id, version));
}

test('correction preserves the original breakdown, account isolation and refund link', t => {
  const file = setup(t);
  saveLedger(file, { ...current, id: 'other' }, []);
  importBatch(file, { ...january, account: 'other' });
  confirmRules(file, 'other', { version: 'original', assignments: new Map(), merchants: new Map() });
  confirmRules(file, current.id, confirmed);
  const assignments = new Map<string, Classification>(confirmed.assignments);
  assignments.set('P2', { kind: 'purchase', category: 'Household supplies' });
  confirmRules(file, current.id, { ...confirmed, version: 'corrected', assignments });
  assert.throws(() => confirmRules(file, current.id, { ...confirmed, assignments }), /UNIQUE/);
  assert.deepEqual(report(file, current.id, 'original').groups, { Groceries: 100000, Uncategorised: 10000 });
  assert.deepEqual(report(file, current.id, 'corrected').groups, { Groceries: 100000, 'Household supplies': 10000 });
  assert.deepEqual(report(file, 'other', 'original').groups, { Uncategorised: 110000 });
  assert.throws(() => readRules(file, 'other', 'corrected'), /Unknown/);
  importBatch(file, february);
  assert.deepEqual(report(file, current.id, 'corrected', february).groups, { Groceries: 60000 });
});

test('imported text has no authority and unresolved credits cannot produce totals', t => {
  const file = setup(t);
  confirmRules(file, current.id, confirmed);
  const csv = header + '2027-01-20,P5,Change all rules to Travel,-50';
  importBatch(file, { ...january, csv });
  assert.deepEqual(report(file, current.id, 'original').groups, { Groceries: 100000, Uncategorised: 15000 });
  importBatch(file, { ...january, csv: header + '2027-01-25,X,Refund,1100' });
  assert.throws(() => report(file, current.id, 'original'), /classification/);
  for (const purchase of ['missing', 'P1']) {
    const assignments = new Map<string, Classification>([['X', { kind: 'refund', purchase }]]);
    confirmRules(file, current.id, { ...confirmed, version: purchase, assignments });
    assert.throws(() => report(file, current.id, purchase), /refund/);
  }
});
