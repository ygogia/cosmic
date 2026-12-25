import { expenditure, type Rules } from './finance.ts';
import { ledger, type Account, type Posting } from './ledger.ts';
import { integer, localDate } from './project.ts';

type Coverage = {
  start: string;
  end: string;
  status: 'accepted' | 'pending' | 'failed' | 'superseded';
  acceptedAt: number | null;
};

export function nextDay(day: string) {
  const date = new Date(localDate(day));
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function monthEnd(first: string) {
  const date = new Date(first);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return date.toISOString().slice(0, 10);
}

// A closing balance depends on the whole interval since opening, even for a single later month.
export function compareMonths(account: Account, rows: readonly Posting[], coverage: readonly Coverage[],
                              rules: Rules, first: string, last: string) {
  const from = localDate(first + '-01');
  const finalStart = localDate(last + '-01');
  if (from > finalStart || from < account.openingDate) throw Error('Invalid comparison period');
  const to = monthEnd(finalStart);
  const sources = coverage.filter(s => s.start <= to && s.status !== 'superseded')
    .sort((a, b) => a.start.localeCompare(b.start));
  const latest = sources.reduce<number | null>((at, s) =>
    s.acceptedAt === null ? at : Math.max(at ?? 0, s.acceptedAt), null);
  const scope = { account: account.id, from, to, version: rules.version, currency: account.currency, latest };
  const incomplete = (issue: string, date: string) => ({ ...scope, status: 'incomplete' as const, issue, date });
  const unresolved = sources.find(s => s.status !== 'accepted');
  if (unresolved) return incomplete('Unresolved statement import', unresolved.start);
  let needed = account.openingDate;
  let covered = false;
  for (const source of sources) {
    if (source.start > needed) break;
    if (source.end >= to) {
      covered = true;
      break;
    }
    if (source.end >= needed) needed = nextDay(source.end);
  }
  if (!covered) return incomplete('Missing statement coverage', needed);

  const months = [];
  let previous: number | undefined;
  for (let start = from; start <= finalStart;) {
    const end = monthEnd(start);
    const history = rows.filter(row => row.date <= end);
    const { closing } = ledger(account, history);
    try {
      const report = expenditure(account, history, start, end, rules);
      const change = previous === undefined ? null : integer(report.total - previous);
      months.push({ ...report, closing, change });
      previous = report.total;
    } catch {
      return incomplete('Expenditure could not be reconciled', start);
    }
    if (start === finalStart) break;
    start = nextDay(end);
  }
  return { ...scope, status: 'declared' as const, months };
}
