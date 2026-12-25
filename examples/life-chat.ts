import { graph, type Life } from '../src/life.ts';
import { assess, revise, type Finding } from '../src/commitments.ts';
import { permit, type Authority } from '../src/delegation.ts';
import { fictionalLife, today } from './life-household.ts';

export const views = ['overview', 'connections', 'pickup', 'care', 'evidence', 'delayed', 'rescheduled'] as const;
export type View = typeof views[number];

const day = (date: string) => new Date(date).toLocaleDateString('en-GB',
  { timeZone: 'UTC', day: 'numeric', month: 'short' });
const money = (amount: number) => '₹' + (amount / 100).toLocaleString('en-IN');

export function describe(life: Life, finding: Finding) {
  const g = graph(life);
  const event = g.events.find(e => e.id === finding.id)!;
  const duty = g.get(event.responsibility, 'responsibility');
  const owner = g.get(duty.coordinator, 'person').label;
  const prefix = day(finding.date) + ' · ' + event.label + ' · ';
  const amount = event.kind === 'movement' && event.resource === 'leave'
    ? finding.shortfall + ' leave days' : money(finding.shortfall ?? 0);
  switch (finding.reason) {
    case 'handoff': return prefix + finding.time + ' still needs acceptance. ' + owner + ' remains responsible.';
    case 'due': return prefix + 'Assigned to ' + owner + '.';
    case 'overdue': return prefix + 'Overdue. Check with ' + owner + '.';
    case 'gap': return prefix + 'Projected ' + (event.kind === 'movement' && event.resource === 'leave' ? 'shortfall' : 'funding gap') + ' of ' + amount + '.';
    case 'reserve': return prefix + 'Projected ' + amount + ' below reserve.';
  }
}

function render(original: Life, view: View, date: string) {
  const hypothetical = view === 'delayed' || view === 'rescheduled';
  let life = original;
  if (hypothetical) life = revise(life, { id: 'salary', date: '2027-01-12', evidence: 'plan' });
  if (view === 'rescheduled') life = revise(life, { id: 'deposit', date: '2027-01-13', evidence: 'plan' });
  const g = graph(life);
  const result = assess(life, date);
  const lines = ['Fictional household · ' + date + (hypothetical ? ' · What if' : '')];
  if (result.status === 'incomplete') {
    return [...lines, 'Check incomplete. Review the dates and evidence for ' +
      result.sources.map(id => g.get(id, 'evidence').label).join(', ') + '.'].join('\n');
  }
  const label = (id: string) => g.nodes.get(id)!.label;
  const path = (a: string, b: string) => g.path(a, b).map(label).join(' → ');
  const funding = result.findings.filter(f => f.reason === 'gap' || f.reason === 'reserve');
  if (hypothetical) {
    lines.push(view === 'delayed' ? 'Salary moves to 12 Jan.' : 'Salary moves to 12 Jan and the deposit to 13 Jan.');
    lines.push(...funding.map(f => describe(life, f)));
    if (!funding.some(f => f.reason === 'gap')) lines.push('No projected funding gap.');
    if (funding.length) lines.push('First decision · Protect the reserve by ' + day(funding[0].date) + '.');
    lines.push('Projection only. No payment or commitment changed.');
  } else if (view === 'connections') {
    lines.push('What connects these plans?', path('job', 'school'), path('home', 'trip'), path('trip', 'leave'),
      'Schooling also includes pickup. A cash forecast cannot confirm a collector.');
  } else if (view === 'pickup') {
    const event = g.get('pickup', 'handoff');
    const duty = g.get(event.responsibility, 'responsibility');
    lines.push(day(event.date) + ' · ' + event.time + ' · ' + label(event.id) + ' for ' + label(duty.beneficiary));
    if (result.findings.some(f => f.id === event.id)) {
      if (event.response && event.response.revision < event.revision) {
        lines.push('The pickup time changed. The earlier reply no longer confirms coverage.');
      }
      const declined = event.response?.decision === 'decline' && event.response.revision === event.revision
        && event.response.collector === event.collector;
      const decision = declined ? label(event.collector) + ' declined. Find another collector.'
        : 'Ask ' + label(event.collector) + ' to confirm the current time.';
      lines.push(label(duty.coordinator) + ' must arrange coverage. ' + decision + ' No message sent.');
    } else lines.push(label(event.collector) + ' accepted revision ' + event.revision + '.');
    lines.push('Source · ' + label(event.evidence));
  } else if (view === 'care') {
    const event = g.get('appointment', 'deadline');
    const duty = g.get(event.responsibility, 'responsibility');
    const pending = result.findings.find(f => f.id === event.id);
    lines.push('For ' + label(duty.beneficiary) + ' · ' + (pending ? describe(life, pending) : 'Confirmation recorded.'),
      'Source · ' + label(event.completedBy ?? event.evidence));
  } else if (view === 'evidence') {
    lines.push('What informed this check?');
    for (const node of life.nodes) {
      if (node.kind === 'evidence') lines.push(node.label + ' · ' + node.basis + ' · checked ' +
        (node.checked ? day(node.checked) : 'unknown') + ' · valid through ' + day(node.validThrough));
    }
    lines.push('Projected cash movements and leave requests remain unconfirmed.');
  } else {
    lines.push(result.findings.length ? 'Needs attention' : 'No outstanding issues in the listed checks.');
    lines.push(...result.findings.map(f => describe(life, f)));
    lines.push('Projected month end · ' + money(result.forecast.closing.cash) + ' and ' +
      result.forecast.closing.leave + ' leave day remaining.');
    lines.push('Explore · pickup, care, connections, evidence, delayed or rescheduled');
  }
  return lines.join('\n');
}

// Authority comes from the harness. The chat request supplies only one view.
export function lifeAnswer(input: unknown, date: string, access: () => Authority, load: () => Life) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.hasOwn(input, 'view') ||
      Object.keys(input).length !== 1) throw Error('Expected one fictional view');
  const { view } = input as { view: View };
  if (!views.includes(view)) throw Error('Unknown fictional view');
  const { id, destination, owner } = permit(access(), date);
  const life = load();
  if (life.owner !== owner) throw Error('Access denied');
  const text = render(life, view, date);
  const after = permit(access(), date);
  if (after.id !== id || after.owner !== owner || after.destination !== destination) throw Error('Access denied');
  return text;
}

export function demoAuthority(): Authority {
  return {
    session: { caller: 'alex', destination: 'demo-inbox', private: true },
    grant: { id: 'fictional', owner: 'alex', destination: 'demo-inbox', through: '2027-01-07',
      readLife: true, releaseSummary: true, runChecks: false, manageWatch: false }
  };
}

export const lifeTool = {
  name: 'cosmic_life',
  label: 'Cosmic household',
  description: 'Explore a fictional household, revised pickup and cash-flow alternatives. Read only.',
  parameters: {
    type: 'object', properties: { view: { type: 'string', enum: views } },
    required: ['view'], additionalProperties: false
  },
  async execute(_id: string, input: unknown) {
    const text = lifeAnswer(input, today, demoAuthority, fictionalLife);
    return { content: [{ type: 'text' as const, text }], details: { synthetic: true } };
  }
};
