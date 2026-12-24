import test from 'node:test';
import assert from 'node:assert/strict';
import { ledger } from '../src/ledger.ts';

const account = { id: 'a', currency: 'INR', openingDate: '2027-01-01', opening: 500 };
const row = { account: 'a', reference: '1', amount: -100, description: 'Demo', date: '2027-01-01' };

test('deduplication uses the account reference, not the amount or date', () => {
  const result = ledger(account, [row, row, { ...row, reference: '2' }]);
  assert.equal(result.closing, 300);
  assert.equal(result.postings.length, 2);
  assert.throws(() => ledger(account, [row, { ...row, amount: -200 }]), /Conflicting/);
  assert.throws(() => ledger(account, [{ ...row, account: 'b' }]), /Invalid/);
  assert.throws(() => ledger(account, [{ ...row, date: '2026-12-31' }]), /Invalid/);
});
