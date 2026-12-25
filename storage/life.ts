import { closeSync, openSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { isDeepStrictEqual } from 'node:util';
import { graph, type Event, type Life } from '../src/life.ts';

const schema = [
  'CREATE TABLE history (version INTEGER PRIMARY KEY, snapshot TEXT NOT NULL) STRICT',
  'CREATE TABLE simulation (id INTEGER PRIMARY KEY CHECK (id=1), state TEXT NOT NULL) STRICT'
];

const file = (directory: string) => join(directory, 'life.sqlite');
function connect(directory: string, write: boolean) {
  const mode = write ? 'rw' : 'ro';
  return new DatabaseSync(pathToFileURL(file(directory)).href + '?mode=' + mode, { readOnly: !write });
}

export function createLife(directory: string, initial: Life) {
  graph(initial);
  closeSync(openSync(file(directory), 'wx', 0o600));
  const db = connect(directory, true);
  try {
    db.exec('BEGIN IMMEDIATE');
    for (const statement of schema) db.exec(statement);
    db.prepare('INSERT INTO history VALUES (1, ?)').run(JSON.stringify(initial));
    db.exec('PRAGMA application_id = 1129272140; PRAGMA user_version = 1; COMMIT');
  } finally {
    db.close();
  }
  try {
    writeFileSync(join(directory, 'context.md'), '# Household notes\n\nFictional context only.\n',
      { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
}

export function transaction<T>(directory: string, write: boolean, work: (db: DatabaseSync) => T): T {
  const db = connect(directory, write);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    const tables = db.prepare('SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name').all();
    if (db.prepare('PRAGMA application_id').get()?.application_id !== 1129272140 ||
        db.prepare('PRAGMA user_version').get()?.user_version !== 1 ||
        tables.length !== schema.length || tables.some((table, i) => table.sql !== schema[i])) {
      throw Error('Unsupported life workspace');
    }
    const result = work(db);
    db.exec('COMMIT');
    return result;
  } finally {
    db.close();
  }
}

export function snapshot(db: DatabaseSync, version?: number) {
  const row = version === undefined
    ? db.prepare('SELECT * FROM history ORDER BY version DESC LIMIT 1').get()
    : db.prepare('SELECT * FROM history WHERE version = ?').get(version);
  if (!row) throw Error('Missing life snapshot');
  const life: Life = JSON.parse(String(row.snapshot));
  graph(life);
  return { version: Number(row.version), life };
}

export function readLife(directory: string, version?: number) {
  return transaction(directory, false, db => snapshot(db, version));
}

// Receiving a reply is evidence about the current arrangement, not a change to its terms.
function terms(event: Event) {
  const copy = { ...event };
  if (copy.kind === 'handoff') delete copy.response;
  if (copy.kind === 'deadline') delete copy.completedBy;
  return copy;
}

// Only the trusted synthetic harness supplies updates. There is no chat write operation.
export function saveLife(directory: string, expected: number, next: Life) {
  return transaction(directory, true, db => {
    const current = snapshot(db);
    if (current.version !== expected || current.life.owner !== next.owner) throw Error('Conflicting snapshot');
    const before = graph(current.life);
    const after = graph(next);
    for (const event of before.events) {
      const candidate = after.nodes.get(event.id);
      if (!candidate || candidate.kind !== event.kind) throw Error('Missing or changed event identity');
      if (!isDeepStrictEqual(terms(event), terms(candidate)) && candidate.revision !== event.revision + 1) {
        throw Error('Expected next event revision');
      }
    }
    db.prepare('INSERT INTO history VALUES (?, ?)').run(expected + 1, JSON.stringify(next));
    return expected + 1;
  });
}
