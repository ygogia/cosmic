import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFinanceWorkspace, saveLedger } from '../adapters/finance-workspace.ts';
import { confirmRules } from '../adapters/classifications.ts';
import { importBatch } from '../adapters/statement-history.ts';
import { spendingHistory, saveInventory, compareWorth } from '../adapters/finance-reports.ts';
import { current, confirmed, january, february, march, inventory, header } from '../examples/statements.ts';

function setup(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'cosmic-report-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'finance.sqlite');
  createFinanceWorkspace(file);
  saveLedger(file, current, []);
  confirmRules(file, current.id, confirmed);
  return file;
}
const scope = ['cash', 'loan'];
const jan = inventory(january.end, 890000, 200000);
const feb = inventory(february.end, 830000, 100000);
const compare = (file: string) => spendingHistory(file, current.id, confirmed.version, '2027-01', '2027-03');

test('reopen with no imports to compare calendar months and separate dated inventories', t => {
  const file = setup(t);
  for (const batch of [march, january, february]) importBatch(file, batch);
  saveInventory(file, january.end, 'INR', scope, jan);
  saveInventory(file, february.end, 'INR', [...scope].reverse(), feb);
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { spendingHistory, compareWorth } from './adapters/finance-reports.ts';
    const file = process.argv[1];
    console.log(JSON.stringify([
      spendingHistory(file, 'current', 'original', '2027-01', '2027-03'),
      compareWorth(file, '2027-01-31', '2027-02-28')
    ]));
  `, file], { encoding: 'utf8' });
  const [report, worth]: [ReturnType<typeof compare>, ReturnType<typeof compareWorth>] = JSON.parse(output);
  assert.deepEqual(report, compare(file));
  assert.equal(report.status, 'declared');
  assert.deepEqual(report.months.map(({ total, closing, change, groups }) => {
    assert.equal(Object.values<number>(groups).reduce((a, b) => a + b), total);
    return [total, closing, change];
  }), [[110000, 890000, null], [60000, 830000, -50000], [30000, 800000, -30000]]);
  assert.deepEqual([worth.first.total, worth.last.total, worth.change], [690000, 730000, 40000]);
});

test('a gap or failed attempt withholds later balances even for March alone', t => {
  const file = setup(t);
  importBatch(file, january);
  importBatch(file, march);
  const gap = spendingHistory(file, current.id, confirmed.version, '2027-03', '2027-03');
  assert.equal(gap.status, 'incomplete');
  assert.equal(gap.date, '2027-02-01');
  assert.ok(!('months' in gap));
  importBatch(file, february);
  const recovered = compare(file);
  assert.equal(recovered.status, 'declared');
  assert.equal(recovered.months[2].closing, 800000);
  importBatch(file, { ...february, csv: 'unreadable' });
  assert.equal(compare(file).status, 'incomplete');
  assert.equal(spendingHistory(file, current.id, confirmed.version, '2027-01', '2027-01').status, 'declared');
});

test('a failed credit classification or undocumented ledger row cannot silently enter a report', t => {
  const file = setup(t);
  for (const batch of [january, february, march]) importBatch(file, batch);
  saveLedger(file, current, [{ account: current.id, reference: 'U', date: march.start, amount: -1, description: 'U' }]);
  assert.throws(() => compare(file), /evidence/);
  importBatch(file, { ...march, csv: header + '2027-03-01,U,U,-0.01\n2027-03-01,X,Unknown,50' });
  assert.equal(compare(file).status, 'incomplete');
});

test('inventories reject omissions, inconsistent dates and currency changes', t => {
  const file = setup(t);
  saveInventory(file, january.end, 'INR', scope, jan);
  for (const invalid of [[feb[0]], [feb[0], jan[1]], [feb[0], { ...feb[1], currency: 'USD' }]]) {
    assert.throws(() => saveInventory(file, february.end, 'INR', scope, invalid));
    assert.throws(() => compareWorth(file, january.end, february.end), /Missing/);
  }
  saveInventory(file, february.end, 'INR', ['cash'], [feb[0]]);
  assert.throws(() => compareWorth(file, january.end, february.end), /Incompatible/);
  saveInventory(file, march.end, 'USD', scope, feb.map(v => ({ ...v, date: march.end, currency: 'USD' })));
  assert.throws(() => compareWorth(file, january.end, march.end), /Incompatible/);
});
