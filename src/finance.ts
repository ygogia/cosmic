import { ledger, type Account, type Posting } from './ledger.ts';
import { integer, localDate } from './project.ts';

export type Classification =
  | { kind: 'purchase'; category: string }
  | { kind: 'refund'; purchase: string }
  | { kind: 'transfer' | 'card-payment' | 'income' };

export type Rules = {
  version: string;
  assignments: ReadonlyMap<string, Classification>;
  merchants: ReadonlyMap<string, string>;
};

export function expenditure(account: Account, rows: readonly Posting[], from: string, to: string, rules: Rules) {
  const { postings } = ledger(account, rows);
  if (localDate(from) > localDate(to) || from < account.openingDate || !rules.version.trim()) {
    throw Error('Invalid period or rule version');
  }
  const purchases = new Map<string, { category: string; remaining: number }>();
  const groups = new Map<string, number>();
  let total = 0;
  function add(date: string, category: string, amount: number) {
    if (date < from || date > to) return;
    total = integer(total + amount);
    groups.set(category, integer((groups.get(category) ?? 0) + amount));
  }

  // Purchases precede refunds on tied posting dates, even in reverse-sorted files.
  postings.sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);
  for (const row of postings) {
    if (row.date > to) continue;
    const rule = rules.assignments.get(row.reference);
    if (rule?.kind === 'transfer' || rule?.kind === 'card-payment') continue;
    if (row.amount < 0) {
      if (rule && rule.kind !== 'purchase') throw Error('Invalid debit classification');
      const category = (rule?.category ?? rules.merchants.get(row.description))?.trim() || 'Uncategorised';
      purchases.set(row.reference, { category, remaining: -row.amount });
      add(row.date, category, -row.amount);
    } else if (rule?.kind === 'refund') {
      const purchase = purchases.get(rule.purchase);
      if (!purchase || row.amount > purchase.remaining) throw Error('Unmatched or excessive refund');
      purchase.remaining -= row.amount;
      add(row.date, purchase.category, -row.amount);
    } else if (rule?.kind !== 'income') {
      throw Error('Credit needs classification');
    }
  }
  return { from, to, currency: account.currency, version: rules.version, total, groups: Object.fromEntries(groups) };
}

export type Valuation = {
  id: string;
  date: string;
  currency: string;
  kind: 'asset' | 'liability';
  amount: number;
  shareBps: number;
};

export function netWorth(date: string, currency: string, expected: readonly string[], values: readonly Valuation[]) {
  localDate(date);
  const missing = new Set(expected);
  if (!/^[A-Z]{3}$/.test(currency) || !missing.size || missing.size !== expected.length) {
    throw Error('Invalid valuation scope');
  }
  let weighted = 0n;
  for (const v of values) {
    if (!v.id.trim() || !missing.delete(v.id) || v.currency !== currency || v.date !== date ||
        !['asset', 'liability'].includes(v.kind) || integer(v.amount) < 0 ||
        integer(v.shareBps) < 0 || v.shareBps > 10_000) throw Error('Invalid or duplicate valuation');
    weighted += (v.kind === 'asset' ? 1n : -1n) * BigInt(v.amount) * BigInt(v.shareBps);
  }
  if (missing.size) throw Error('Missing valuation');
  // Round once to the nearest minor unit, with ties away from zero.
  const total = integer(Number((weighted + (weighted < 0n ? -5000n : 5000n)) / 10_000n));
  return { date, currency, total };
}

export function fireScenario(annualSpending: number, withdrawalBps: number, currency: string) {
  if (integer(annualSpending) < 0 || integer(withdrawalBps) <= 0 || withdrawalBps > 10_000 ||
      !/^[A-Z]{3}$/.test(currency)) throw Error('Invalid scenario');
  const rate = BigInt(withdrawalBps);
  const target = integer(Number((BigInt(annualSpending) * 10_000n + rate - 1n) / rate));
  return { annualSpending, withdrawalBps, currency, target };
}
