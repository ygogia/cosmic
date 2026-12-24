import { importStatement } from '../adapters/statements.ts';
import { expenditure, fireScenario, netWorth } from '../src/finance.ts';
import { checkSpending } from '../src/spending-monitor.ts';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const from = '2027-01-01';
const to = '2027-01-31';
const currency = 'INR';
const account = { id: 'current', openingDate: from, opening: 8_000_000, currency };
const statement = `Transaction Date,Reference,Narration,Debit,Credit
02/01/2027,S1,Salary,,90000
03/01/2027,P1,Market,1000,
04/01/2027,R1,Refund,,200
05/01/2027,T1,Savings,500,
06/01/2027,P2,Other,100,`;
const book = importStatement(account, statement, 'india');
const spending = expenditure(account, book.postings, from, to, {
  version: 'demo-1',
  assignments: new Map(Object.entries({
    S1: { kind: 'income' }, R1: { kind: 'refund', purchase: 'P1' }, T1: { kind: 'transfer' }
  } as const)),
  merchants: new Map([['Market', 'Groceries']])
});
const position = { date: to, currency, shareBps: 10_000 } as const;
const worth = netWorth(to, currency, ['current', 'savings', 'loan'], [
  { ...position, id: 'current', kind: 'asset', amount: book.closing },
  { ...position, id: 'savings', kind: 'asset', amount: 50_000 },
  { ...position, id: 'loan', kind: 'liability', amount: 2_000_000 }
]);
const fire = fireScenario(60_000_000, 400, currency);
const money = (value: number) => '₹' + (value / 100).toLocaleString('en-IN');
console.log('Fictional household · January 2027');
console.log('Net expenditure', money(spending.total));
for (const [category, amount] of Object.entries(spending.groups)) console.log(category, money(amount));
console.log('Net worth at', worth.date, money(worth.total));
console.log('Separate FIRE illustration using', money(fire.annualSpending),
  'annual portfolio spending at', fire.withdrawalBps / 100 + '%:', money(fire.target));

if (process.argv.includes('--monitor')) {
  const file = join(mkdtempSync(join(tmpdir(), 'cosmic-spending-')), 'alerts.sqlite');
  const watch = { id: 'demo-jan-2027-v1', currency, limit: 80_000, maxAgeMs: 60_000 };
  const now = Date.parse('2027-01-31T12:00:00Z');
  const input = { total: spending.total, currency, observedAt: now };
  console.log('Fictional spending limit', money(watch.limit));
  console.log('First check', checkSpending(file, watch, now, input));
  console.log('Reopened database', checkSpending(file, watch, now + 1, input));
}
