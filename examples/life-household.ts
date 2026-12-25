import { baseline, household } from './household.ts';
import type { Life, Node } from '../src/life.ts';

const arrangements = [
  ['job', 'Work', 'Employment'], ['home', 'Housing', 'Home loan'],
  ['school', 'Education', 'Schooling'], ['trip', 'Travel', 'Family holiday'],
  ['care', 'Care', 'Family appointment']
];
const duties = [
  ['pay', 'job', 'Check payday', 'alex'], ['housing', 'home', 'Cover instalments', 'alex'],
  ['tuition', 'school', 'Cover fees', 'sam'], ['collect', 'school', 'Arrange pickup', 'sam'],
  ['travel', 'trip', 'Plan the trip', 'sam'], ['visit', 'care', 'Confirm the appointment', 'lee']
];
const movements = {
  salary: ['Salary', 'pay'], emi: ['Loan instalment', 'housing'], fees: ['School fees', 'tuition'],
  deposit: ['Trip deposit', 'travel'], holiday: ['Leave request', 'travel']
};

export const today = '2027-01-01';

export function fictionalLife(): Life {
  const nodes: Node[] = [
    { kind: 'person', id: 'alex', label: 'Alex' },
    { kind: 'person', id: 'sam', label: 'Sam' },
    { kind: 'person', id: 'lee', label: 'Lee' },
    { kind: 'relationship', id: 'family', label: 'Siblings', from: 'alex', to: 'lee' },
    ...arrangements.map(([id, domain, label]) => ({ kind: 'arrangement' as const, id, domain, label })),
    ...duties.map(([id, arrangement, label, beneficiary]) => ({
      kind: 'responsibility' as const, id, label, arrangement, coordinator: 'alex', beneficiary
    })),
    ...['Opening balances', 'Commitment schedule', 'School notice', 'Collector reply', 'Care reminder']
      .map((label, i) => ({
        kind: 'evidence' as const, id: ['opening', 'plan', 'notice', 'reply', 'reminder'][i], label,
        checked: today, validThrough: '2027-01-07', basis: i === 1 ? 'planned' as const : 'observed' as const
      })),
    ...Object.entries(household).map(([id, resource]) => ({
      ...resource, kind: 'resource' as const, id, label: id === 'cash' ? 'Cash' : 'Leave',
      owner: 'alex', evidence: 'opening'
    })),
    ...baseline.map(item => ({
      ...item, kind: 'movement' as const, label: movements[item.id][0], responsibility: movements[item.id][1],
      revision: 1, evidence: 'plan'
    })),
    { kind: 'handoff', id: 'pickup', label: 'School pickup', responsibility: 'collect',
      evidence: 'notice', date: '2027-01-05', time: '13:00', revision: 2, collector: 'lee',
      response: { collector: 'lee', revision: 1, decision: 'accept', evidence: 'reply' } },
    { kind: 'deadline', id: 'appointment', label: 'Confirm care appointment', responsibility: 'visit',
      date: '2027-01-03', revision: 1, evidence: 'reminder' }
  ];
  return { owner: 'alex', nodes };
}
