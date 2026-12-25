import type { compareMonths } from './monthly.ts';
import { integer, localDate } from './project.ts';

export type SummaryRequest = { account: string; first: string; last: string };
type Scope = SummaryRequest & { version: string };
export type Context = { caller: string; destination: string; private: boolean };
export type Grant = Scope & {
  caller: string;
  destination: string;
  readSpending: boolean;
  releaseTotals: boolean;
};

type Report = ReturnType<typeof compareMonths>;
export type Access = {
  context: () => Context;
  grant: () => Grant | undefined;
  read: (scope: Readonly<Scope>) => Report | Promise<Report>;
};

function authorise(access: Access, request: SummaryRequest) {
  const context = access.context();
  const grant = access.grant();
  if (!grant || context.private !== true || !context.caller.trim() || !context.destination.trim() ||
      grant.caller !== context.caller || grant.destination !== context.destination ||
      grant.readSpending !== true || grant.releaseTotals !== true ||
      grant.account !== request.account || grant.first !== request.first || grant.last !== request.last ||
      !grant.version.trim()) throw Error('Access denied');
  return { caller: context.caller, destination: context.destination, version: grant.version };
}

// The trusted host supplies identity and grants. The caller cannot choose where results go.
export async function spendingSummary(access: Access, request: SummaryRequest) {
  const before = authorise(access, request);
  const scope = Object.freeze({ ...request, version: before.version });
  const report = await access.read(scope);
  const after = authorise(access, scope);
  if (before.caller !== after.caller || before.destination !== after.destination ||
      before.version !== after.version || report.version !== scope.version || report.account !== scope.account ||
      report.from !== scope.first + '-01' || localDate(report.to).slice(0, 7) !== scope.last) throw Error('Access denied');

  const period = { from: report.from, to: report.to };
  if (report.status === 'incomplete') return { ...period, status: 'incomplete' as const };
  if (!/^[A-Z]{3}$/.test(report.currency)) throw Error('Invalid currency');
  const months = report.months.map(({ from, to, total, currency }) => {
    if (localDate(from) < report.from || localDate(to) > report.to || to < from ||
        currency !== report.currency) throw Error('Invalid report scope');
    return { month: from.slice(0, 7), total: integer(total) };
  });
  return { ...period, status: 'declared' as const, currency: report.currency, months };
}
