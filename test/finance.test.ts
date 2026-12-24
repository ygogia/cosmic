import test from 'node:test';
import assert from 'node:assert/strict';
import { expenditure, fireScenario, netWorth, type Rules } from '../src/finance.ts';

const date = '2027-01-31';
const account = { id: 'demo', opening: 0, openingDate: '2027-01-01', currency: 'INR' };
const row = (reference: string, amount: number, description = 'Other') =>
  ({ account: account.id, date, reference, description, amount });
const rules: Rules = {
  version: '1',
  merchants: new Map([['Market', 'Groceries']]),
  assignments: new Map(Object.entries({
    r: { kind: 'refund', purchase: 'p' }, t: { kind: 'transfer' },
    c: { kind: 'card-payment' }, s: { kind: 'income' }
  } as const))
};

test('categories reconcile after refunds, transfers, card payments and duplicate purchases', () => {
  const purchase = row('p', -100_000, 'Market');
  const rows = [row('r', 20_000), purchase, row('t', -50_000), row('c', -70_000),
    row('u', -10_000), row('s', 80_000), purchase];
  const result = expenditure(account, rows, account.openingDate, date, rules);
  assert.deepEqual(result.groups, { Groceries: 80_000, Uncategorised: 10_000 });
  assert.equal(result.total, 90_000);
  assert.equal(Object.values(result.groups).reduce((a, b) => a + b), result.total);
});

test('refund reduces expenditure in its posting period using original category', () => {
  const rows = [{ ...row('p', -100, 'Market'), date: account.openingDate }, row('r', 50)];
  assert.deepEqual(expenditure(account, rows, date, date, rules).groups, { Groceries: -50 });
  assert.throws(() => expenditure(account, [row('r', 1)], date, date, rules), /refund/);
  assert.throws(() => expenditure(account, [row('p', -10), row('r', 11)], date, date, rules), /refund/);
  assert.throws(() => expenditure(account, [row('x', 1)], date, date, rules), /classification/);
});

test('valuation requires a complete, dated, currency-consistent inventory', () => {
  const asset = { id: 'a', date, currency: 'INR', kind: 'asset', amount: 101, shareBps: 5000 } as const;
  const debt = { ...asset, id: 'b', kind: 'liability', amount: 201 } as const;
  const expected = ['a', 'b'];
  assert.equal(netWorth(date, 'INR', expected, [asset, debt]).total, -50);
  assert.equal(netWorth(date, 'INR', ['b'], [debt]).total, -101);
  assert.throws(() => netWorth(date, 'INR', expected, [asset]), /Missing/);
  for (const invalid of [asset, { ...debt, currency: 'USD' }, { ...debt, date: '2027-01-01' },
    { ...debt, shareBps: 10001 }]) {
    assert.throws(() => netWorth(date, 'INR', expected, [asset, invalid]), /valuation/);
  }
});

test('FIRE uses explicit basis points, rounds up and rejects unsafe results', () => {
  assert.equal(fireScenario(60_000_000, 400, 'INR').target, 1_500_000_000);
  assert.equal(fireScenario(1, 300, 'INR').target, 34);
  for (const rate of [0, -1, 1.5, 10001, NaN]) assert.throws(() => fireScenario(100, rate, 'INR'));
  assert.throws(() => fireScenario(Number.MAX_SAFE_INTEGER, 1, 'INR'), /integer/);
});
