import { DatabaseSync } from 'node:sqlite';
import { integer } from './project.ts';

type Watch = {
  id: string; // One account, period, rule version and private destination per id.
  currency: string;
  limit: number;
  maxAgeMs: number;
};
type Snapshot = { total: number; currency: string; observedAt: number };

// The database contains alert state only. No statements, merchant names or model calls.
export function checkSpending(path: string, watch: Watch, now: number, input?: Snapshot) {
  if (!watch.id.trim() || !/^[A-Z]{3}$/.test(watch.currency) || integer(watch.limit) < 0 ||
      integer(watch.maxAgeMs) < 0 || integer(now) < 0) throw Error('Invalid spending watch');
  if (input && (input.currency !== watch.currency || integer(input.observedAt) < 0)) {
    throw Error('Invalid snapshot');
  }
  const key = JSON.stringify([watch.id, watch.currency, watch.limit]);
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      PRAGMA busy_timeout = 3000;
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS spending_watch (
        id TEXT PRIMARY KEY, observed INTEGER NOT NULL, breached INTEGER NOT NULL,
        incomplete INTEGER NOT NULL, episode INTEGER NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS spending_alert (
        id TEXT NOT NULL, episode INTEGER NOT NULL, created INTEGER NOT NULL,
        PRIMARY KEY (id, episode)
      ) STRICT;
    `);
    const previous = db.prepare('SELECT * FROM spending_watch WHERE id=?').get(key);
    const observed = Number(previous?.observed ?? -1);
    let episode = Number(previous?.episode ?? 0);
    let breached = previous?.breached === 1;
    let timestamp = observed;
    let alert = false;
    const incomplete = !input || input.observedAt > now || now - input.observedAt > watch.maxAgeMs
      || input.observedAt < observed;
    if (input && !incomplete) {
      const next = integer(input.total) > watch.limit;
      if (observed === input.observedAt && next !== breached) throw Error('Conflicting snapshot');
      timestamp = input.observedAt;
      if (next && !breached) {
        episode++;
        db.prepare('INSERT INTO spending_alert VALUES (?, ?, ?)').run(key, episode, now);
        alert = true;
      }
      breached = next;
    }
    db.prepare('INSERT OR REPLACE INTO spending_watch VALUES (?, ?, ?, ?, ?)')
      .run(key, timestamp, Number(breached), Number(incomplete), episode);
    db.exec('COMMIT');
    return { status: incomplete ? 'incomplete' : breached ? 'over' : 'within', alert, episode };
  } finally {
    db.close();
  }
}
