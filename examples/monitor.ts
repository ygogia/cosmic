import { answer } from './answer.ts';
import { household, baseline, scenarios } from './household.ts';
import { project } from '../src/project.ts';

type Snapshot = {
  scenario: keyof typeof scenarios;
  observedAt: number;
};

// Single-process simulation. The caller supplies a trusted route and clock.
export function evaluate(snapshot: Snapshot | undefined, now: number, maxAge: number) {
  if (!snapshot) return { condition: 'missing', text: 'Check incomplete. Missing input.' };
  const age = now - snapshot.observedAt;
  if (!Number.isFinite(age) || !Number.isFinite(maxAge) || maxAge < 0 || age < 0 || age > maxAge) {
    return { condition: 'stale', text: 'Check incomplete. Stale or invalid input.' };
  }
  const text = answer(snapshot.scenario);
  const { timeline } = project(household, baseline, scenarios[snapshot.scenario]);
  const cash = timeline.filter(e => e.resource === 'cash');
  const gap = cash.find(e => e.balance < 0);
  const breach = cash.find(e => e.margin < 0);
  if (!breach) return { condition: 'clear', text: '' };
  return { condition: gap ? 'gap' : 'reserve', text };
}

type Result = ReturnType<typeof evaluate>;
export type Outbox = Map<string, { condition: string; pending?: string }>;

export function queue(state: Outbox, responsibility: string, recipient: string, result: Result) {
  const key = JSON.stringify([responsibility, recipient]);
  // Replace superseded warnings. A clear check closes the episode.
  if (state.get(key)?.condition !== result.condition) {
    state.set(key, { condition: result.condition, pending: result.text || undefined });
  }
  return key;
}

export function dispatch(state: Outbox, key: string, allowed: () => boolean, fakeInbox: string[]) {
  const item = state.get(key);
  if (!item?.pending) return;
  if (!allowed()) {
    state.delete(key);
    return;
  }
  fakeInbox.push(item.pending);
  delete item.pending;
}
