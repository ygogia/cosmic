import { project } from '../src/project.ts';
import { baseline, household, scenarios } from './household.ts';

const rupees = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN');
const day = (date: string) => Number(date.slice(-2)) + ' Jan';
const labels = { emi: 'Loan instalment', fees: 'School fees', deposit: 'Trip deposit' };

export function answer(scenario: unknown) {
  if (typeof scenario !== 'string' || !Object.hasOwn(scenarios, scenario)) {
    throw new Error('Expected baseline, delayed or rescheduled');
  }
  const { timeline, closing } = project(household, baseline, scenarios[scenario as keyof typeof scenarios]);
  const cash = timeline.filter(e => e.resource === 'cash');
  const when = (id: string) => day(cash.find(e => e.id === id)!.date);
  const breach = cash.find(e => e.margin < 0);
  const gap = cash.find(e => e.balance < 0);
  const label = (id: string) => labels[id as keyof typeof labels] ?? id;
  const lines = [
    'Fictional projection · January 2027 · No payments observed or changed.',
    'Salary on ' + when('salary') + ', trip deposit on ' + when('deposit') + '.',
    breach
      ? label(breach.id) + ' on ' + day(breach.date) + ' would leave ' + rupees(breach.balance)
        + ', ' + rupees(-breach.margin) + ' below the ' + rupees(household.cash.floor) + ' reserve.'
      : 'All listed commitments fit above the reserve.',
    gap ? label(gap.id) + ' on ' + day(gap.date) + ' would leave a ' + rupees(-gap.balance) + ' funding gap.'
      : 'No projected funding gap.',
    'Month end assuming all entries post: ' + rupees(closing.cash) + ' and ' + closing.leave + ' leave day remaining.'
  ];
  if (breach) lines.push('First decision: how to protect the reserve by ' + day(breach.date) + '?');
  return lines.join('\n');
}
