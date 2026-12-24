import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { project } from '../src/project.ts';
import { baseline, household, scenarios } from './household.ts';

function seed(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE resource (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, unit TEXT NOT NULL,
      opening INTEGER NOT NULL, floor INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE occurrence (
      id TEXT PRIMARY KEY, date TEXT NOT NULL,
      resource TEXT NOT NULL REFERENCES resource(id), delta INTEGER NOT NULL
    ) STRICT;
    PRAGMA user_version = 1;
  `);
  const resource = db.prepare('INSERT INTO resource VALUES (?, ?, ?, ?, ?)');
  for (const [id, r] of Object.entries(household)) {
    resource.run(id, r.owner, r.unit, r.opening, r.floor);
  }
  const entry = db.prepare('INSERT INTO occurrence VALUES (?, ?, ?, ?)');
  for (const e of baseline) entry.run(e.id, e.date, e.resource, e.delta);
}

function matches<T>(actual: unknown, expected: T): actual is T {
  return isDeepStrictEqual(actual, expected);
}

function load(db: DatabaseSync) {
  const version = db.prepare('PRAGMA user_version').get()?.user_version;
  if (version === 0 && !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()) seed(db);
  else if (version !== 1) throw new Error('Unsupported demo schema');

  // SQLite rows have null prototypes. Compare complete records before projecting.
  const resources: unknown = Object.fromEntries(db.prepare('SELECT * FROM resource').all()
    .map(({ id, ...values }) => [id, values]));
  const entries: unknown = db.prepare('SELECT * FROM occurrence ORDER BY id').all().map(row => ({ ...row }));
  const expected = [...baseline].sort((a, b) => a.id.localeCompare(b.id));
  if (!matches(resources, household) || !matches(entries, expected)) {
    throw new Error('Incomplete or changed synthetic fixture');
  }
  return { resources, entries };
}

export function localDemo(directory: string) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(directory, 'forecast.sqlite'));
  let snapshot;
  try {
    db.exec('BEGIN IMMEDIATE');
    snapshot = load(db);
    db.exec('COMMIT');
  } finally {
    // Closing also rolls back any uncommitted fixture creation.
    db.close();
  }

  try {
    writeFileSync(join(directory, 'notes.md'),
      '# Fictional household · January 2027\n\nKeep a reserve for school fees. Review the trip deposit before payday.\n',
      { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }

  return Object.entries(scenarios).map(([name, changes]) => {
    const { timeline, closing } = project(snapshot.resources, snapshot.entries, changes);
    const cash = timeline.filter(row => row.resource === 'cash');
    return {
      name,
      reserveBreach: cash.find(row => row.margin < 0)?.date ?? null,
      fundingGap: cash.find(row => row.balance < 0)?.date ?? null,
      closingCashPaise: closing.cash,
      remainingLeaveDays: closing.leave
    };
  });
}
