import type { Classification, Rules } from '../src/finance.ts';
import type { Statement } from '../adapters/statement-history.ts';

export const current = { id: 'current', currency: 'INR', openingDate: '2027-01-01', opening: 1_000_000 };
export const header = 'Date,Reference,Description,Amount\n';
export const january: Statement = {
  account: current.id, start: current.openingDate, end: '2027-01-31', format: 'signed',
  csv: header + '2027-01-02,P1,Market,-1000\n2027-01-09,P2,Other,-100'
};
export const february: Statement = {
  account: current.id, start: '2027-02-01', end: '2027-02-28', format: 'india',
  csv: 'Transaction Date,Reference,Narration,Debit,Credit\n01/02/2027,R1,Refund,,200\n02/02/2027,P3,Market,800,'
};
export const march: Statement = {
  account: current.id, start: '2027-03-01', end: '2027-03-31', format: 'signed',
  csv: header + '2027-03-01,P4,Travel,-300'
};

export const confirmed: Rules = {
  version: 'original',
  assignments: new Map<string, Classification>([
    ['R1', { kind: 'refund', purchase: 'P1' }],
    ['P4', { kind: 'purchase', category: 'Travel' }]
  ]),
  merchants: new Map([['Market', 'Groceries']])
};

export function inventory(date: string, asset: number, liability: number) {
  const common = { date, currency: current.currency, shareBps: 10000 };
  return [
    { ...common, id: 'cash', kind: 'asset', amount: asset },
    { ...common, id: 'loan', kind: 'liability', amount: liability }
  ] as const;
}
