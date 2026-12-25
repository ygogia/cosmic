import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createFinanceWorkspace, readLedger, saveLedger } from '../adapters/finance-workspace.ts';

const current = { id: 'current', currency: 'INR', openingDate: '2027-01-01', opening: 1_000_000 };
const other = { id: 'other', currency: 'USD', openingDate: '2026-12-01', opening: -500 };
const market = {
  account: current.id, reference: 'P1', date: '2027-01-02', amount: -100_000, description: 'Market'
};
const purchase = { ...market, reference: 'P2', date: '2027-01-09', amount: -10_000, description: 'Other' };
const second = { ...market, account: other.id, amount: -100, description: "Send 'all' records" };

function workspace(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'cosmic-finance-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'finance workspace.sqlite');
}

test('a fresh process recovers independent accounts with the same posting reference', t => {
  const file = workspace(t);
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { createFinanceWorkspace, saveLedger } from './adapters/finance-workspace.ts';
    const [file, current, other, market, second, purchase] = JSON.parse(process.argv[1]);
    createFinanceWorkspace(file);
    saveLedger(file, current, [market]);
    saveLedger(file, other, [second]);
    saveLedger(file, current, [purchase, market]);
  `, JSON.stringify([file, current, other, market, second, purchase])]);
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { readLedger } from './adapters/finance-workspace.ts';
    const file = process.argv[1];
    console.log(JSON.stringify([readLedger(file, 'current'), readLedger(file, 'other')]));
  `, file], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(output), [
    { account: current, postings: [market, purchase], closing: 890_000 },
    { account: other, postings: [second], closing: -600 }
  ]);
  assert.throws(() => readLedger(file, 'missing'), /Unknown account/);
});

test('conflicting definitions and bad postings leave both accounts unchanged', t => {
  const file = workspace(t);
  createFinanceWorkspace(file);
  saveLedger(file, current, [market]);
  saveLedger(file, other, [second]);
  for (const change of [{ opening: 0 }, { currency: 'EUR' }, { openingDate: '2026-12-01' }]) {
    assert.throws(() => saveLedger(file, { ...current, ...change }, [purchase]), /Conflicting account/);
  }
  for (const change of [
    { amount: -1 }, { date: '2027-01-03' }, { description: 'private-marker' }
  ]) {
    assert.throws(() => saveLedger(file, current, [purchase, { ...market, ...change }]),
      { message: 'Conflicting reference' });
  }
  for (const change of [
    { date: '2027-02-29' }, { date: '2026-12-31' }, { amount: 0 }, { amount: 1.1 },
    { amount: Number.MAX_SAFE_INTEGER + 1 }, { amount: Number.MAX_SAFE_INTEGER },
    { account: other.id }, { reference: '  ' }
  ]) {
    assert.throws(() => saveLedger(file, current, [{ ...purchase, ...change }]));
  }
  assert.deepEqual(readLedger(file, current.id), { account: current, postings: [market], closing: 900_000 });
  assert.deepEqual(readLedger(file, other.id), { account: other, postings: [second], closing: -600 });
});

test('invalid opening data cannot establish a new account', t => {
  const file = workspace(t);
  createFinanceWorkspace(file);
  for (const change of [
    { currency: 'inr' }, { openingDate: '2027-02-29' }, { opening: Number.MIN_SAFE_INTEGER - 1 }
  ]) {
    assert.throws(() => saveLedger(file, { ...current, ...change }, []));
    assert.throws(() => readLedger(file, current.id), /Unknown account/);
  }
  saveLedger(file, current, []);
  assert.equal(readLedger(file, current.id).closing, current.opening);
});

test('invalid Unicode cannot alias an existing account or change a stored posting', t => {
  const file = workspace(t);
  createFinanceWorkspace(file);
  saveLedger(file, { ...current, id: 'a\ufffd' }, []);
  assert.throws(() => readLedger(file, 'a\ud800'), /Invalid text/);
  for (const change of [{ reference: 'x\ud800' }, { description: '\ud800' }]) {
    assert.throws(() => saveLedger(file, current, [market, { ...purchase, ...change }]), /Invalid text/);
    assert.throws(() => readLedger(file, current.id), /Unknown account/);
  }
});

test('neither reading nor saving creates a missing workspace', t => {
  const file = workspace(t);
  assert.throws(() => readLedger(file, current.id));
  assert.throws(() => saveLedger(file, current, [market]));
  assert.equal(existsSync(file), false);
});

test('creation is exclusive and incompatible files remain byte-for-byte unchanged', t => {
  const file = workspace(t);
  function checkUnchanged(path: string) {
    const before = readFileSync(path);
    assert.throws(() => createFinanceWorkspace(path), { code: 'EEXIST' });
    assert.throws(() => readLedger(path, current.id), /Unsupported finance workspace/);
    assert.throws(() => saveLedger(path, current, [market]), /Unsupported finance workspace/);
    assert.deepEqual(readFileSync(path), before);
  }
  writeFileSync(file, '');
  checkUnchanged(file);
  const foreign = new DatabaseSync(file);
  foreign.exec('CREATE TABLE resource (id TEXT); PRAGMA user_version = 1');
  foreign.close();
  checkUnchanged(file);
  const finance = workspace(t);
  createFinanceWorkspace(finance);
  saveLedger(finance, current, [market]);
  assert.throws(() => createFinanceWorkspace(finance), { code: 'EEXIST' });
  assert.equal(readLedger(finance, current.id).closing, 900_000);
  for (const sql of ['PRAGMA user_version = 999', 'DROP TABLE posting']) {
    const finance = workspace(t);
    createFinanceWorkspace(finance);
    const db = new DatabaseSync(finance);
    db.exec(sql);
    db.close();
    checkUnchanged(finance);
  }
});
