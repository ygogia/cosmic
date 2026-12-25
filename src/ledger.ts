import { integer, localDate } from './project.ts';

export type Account = {
  id: string;
  currency: string;
  openingDate: string;
  opening: number; // signed minor units immediately before openingDate
};

export type Posting = {
  account: string;
  reference: string;
  date: string;
  amount: number;
  description: string;
};

export function ledger(account: Account, rows: readonly Posting[]) {
  const openingDate = localDate(account.openingDate);
  if (!account.id.trim() || !/^[A-Z]{3}$/.test(account.currency)) throw Error('Invalid account');
  const byReference = new Map<string, Posting>();
  for (const row of rows) {
    if (row.account !== account.id || !row.reference.trim() || !integer(row.amount)
        || localDate(row.date) < openingDate) throw Error('Invalid posting');
    const previous = byReference.get(row.reference);
    if (previous && (previous.date !== row.date || previous.amount !== row.amount
        || previous.description !== row.description)) throw Error('Conflicting reference');
    byReference.set(row.reference, { ...row });
  }
  // A reproducible order for intermediate sums, without inferring intraday times.
  const postings = [...byReference.values()].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.reference < b.reference ? -1 : a.reference > b.reference ? 1 : 0;
  });
  const closing = postings.reduce((sum, row) => integer(sum + row.amount), integer(account.opening));
  return { account: { ...account }, postings, closing };
}
