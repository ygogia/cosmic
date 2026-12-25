import { graph, type Life, type Movement } from './life.ts';
import { covered } from './coverage.ts';
import { localDate, project } from './project.ts';

type Change = { id: string; date: string; time?: string; evidence: string };

// A revision never grants authority, creates a second occurrence or rewrites the original graph.
export function revise(life: Life, change: Change): Life {
  const copy = structuredClone(life);
  const g = graph(copy);
  const event = g.events.find(e => e.id === change.id);
  if (!event || (change.time !== undefined && event.kind !== 'handoff')) throw Error('Invalid revision');
  if (event.kind === 'handoff' && change.time !== undefined) event.time = change.time;
  if (event.kind === 'deadline') delete event.completedBy;
  event.date = change.date;
  event.evidence = change.evidence;
  event.revision++;
  graph(copy);
  return copy;
}

export type Finding = {
  id: string; date: string; revision: number;
  reason: 'reserve' | 'gap' | 'handoff' | 'due' | 'overdue';
  shortfall?: number; time?: string;
};

export function assess(life: Life, asOf: string) {
  const g = graph(life);
  localDate(asOf);
  const invalid = new Set<string>();
  function check(id: string, observed = false) {
    const record = g.get(id, 'evidence');
    if (!record.checked || record.checked > asOf || record.validThrough < asOf ||
        (observed && record.basis !== 'observed')) invalid.add(id);
  }
  for (const resource of g.resources) check(resource.evidence, true);
  for (const event of g.events) {
    check(event.evidence);
    if (event.kind === 'handoff' && event.response?.revision === event.revision) {
      check(event.response.evidence, true);
    }
    if (event.kind === 'deadline' && event.completedBy) {
      check(event.completedBy, true);
      const proof = g.get(event.completedBy, 'evidence').completion;
      if (proof?.event !== event.id || proof.revision !== event.revision) invalid.add(event.completedBy);
    }
  }
  if (invalid.size) return { status: 'incomplete' as const, asOf, sources: [...invalid] };

  const resources = Object.fromEntries(g.resources.map(r => [r.id, r]));
  const movements = g.events.filter((e): e is Movement => e.kind === 'movement');
  const forecast = project(resources, movements);
  const findings: Finding[] = [];
  for (const step of forecast.timeline) {
    const event = g.get(step.id, 'movement');
    const { id, date, revision } = event;
    if (step.balance < 0 || step.margin < 0) {
      const gap = step.balance < 0;
      findings.push({ id, date, revision, reason: gap ? 'gap' : 'reserve',
        shortfall: gap ? -step.balance : -step.margin });
    }
  }
  for (const event of g.events) {
    const { id, date, revision } = event;
    if (event.kind === 'handoff') {
      const reply = event.response;
      if (!covered(event, reply && { ...reply, id })) {
        findings.push({ id, date, revision, reason: 'handoff', time: event.time });
      }
    } else if (event.kind === 'deadline' && event.completedBy === undefined) {
      findings.push({ id, date, revision, reason: date < asOf ? 'overdue' : 'due' });
    }
  }
  findings.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return { status: 'checked' as const, asOf, findings, forecast };
}
