import { netWorth, type Valuation } from '../src/finance.ts';
import { compareMonths } from '../src/monthly.ts';
import { integer, localDate } from '../src/project.ts';
import { storedAccount, postings, transaction } from './finance-workspace.ts';
import { attempts } from './statement-history.ts';
import { rulesFor } from './classifications.ts';

export function spendingHistory(file: string, id: string, version: string, first: string, last: string) {
  return transaction(file, false, db => {
    const account = storedAccount(db, id);
    if (!account) throw Error('Unknown account');
    const report = compareMonths(account, postings(db, id), attempts(db, id),
      rulesFor(db, id, version), first, last);
    // A direct ledger write carries no statement evidence.
    if (report.status === 'declared' && db.prepare(`
      SELECT 1 FROM posting p WHERE p.account = ? AND p.date <= ? AND NOT EXISTS (
        SELECT 1 FROM evidence e JOIN attempt a ON a.id = e.attempt
        WHERE e.account = p.account AND e.reference = p.reference AND a.status = 'accepted'
      )`).get(id, report.to)) throw Error('Posting without statement evidence');
    return report;
  });
}

export function saveInventory(file: string, date: string, currency: string,
                              expected: readonly string[], values: readonly Valuation[]) {
  netWorth(date, currency, expected, values);
  transaction(file, true, db => {
    db.prepare('INSERT INTO inventory VALUES (?, ?, ?, ?)')
      .run(date, currency, JSON.stringify([...expected].sort()), JSON.stringify(values));
  });
}

export function compareWorth(file: string, from: string, to: string) {
  if (localDate(from) >= localDate(to)) throw Error('Invalid valuation dates');
  return transaction(file, false, db => {
    function load(date: string) {
      const row = db.prepare('SELECT * FROM inventory WHERE date = ?').get(date);
      if (!row) throw Error('Missing inventory');
      const expected = String(row.expected);
      const result = netWorth(date, String(row.currency), JSON.parse(expected), JSON.parse(String(row.valuations)));
      return { expected, result };
    }
    const a = load(from);
    const b = load(to);
    if (a.expected !== b.expected || a.result.currency !== b.result.currency) throw Error('Incompatible inventories');
    return { first: a.result, last: b.result, change: integer(b.result.total - a.result.total) };
  });
}
