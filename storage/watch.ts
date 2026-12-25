import type { DatabaseSync } from 'node:sqlite';
import { inspect, transition, type Action, type Authority, type Watch } from '../src/delegation.ts';
import { snapshot, transaction } from './life.ts';

function load(db: DatabaseSync): Watch | undefined {
  const row = db.prepare('SELECT state FROM simulation WHERE id=1').get();
  return row && JSON.parse(String(row.state));
}

export function simulate(directory: string, action: Action, time: string, access: () => Authority) {
  return transaction(directory, true, db => {
    const next = transition(load(db), action, time, access, () => snapshot(db));
    db.prepare('INSERT INTO simulation VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET state=excluded.state')
      .run(JSON.stringify(next));
    return next.status;
  });
}

export function watchStatus(directory: string, date: string, auth: Authority) {
  return transaction(directory, false, db => {
    const watch = load(db);
    if (!watch) return undefined;
    inspect(auth, date, watch);
    const last = watch.runs.at(-1);
    return { status: watch.status, checks: watch.runs.length, alerts: watch.inbox.length,
      queued: Boolean(watch.pending), outcome: last?.outcome, checkedAt: last?.at };
  });
}
