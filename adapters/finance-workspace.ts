import { closeSync, openSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { ledger, type Account, type Posting } from '../src/ledger.ts';

const applicationId = 0x434f5346; // COSF
const version = 5;
const schema = [
  `CREATE TABLE account (
    id TEXT PRIMARY KEY, currency TEXT NOT NULL, openingDate TEXT NOT NULL, opening INTEGER NOT NULL
  ) STRICT`,
  `CREATE TABLE attempt (
    id INTEGER PRIMARY KEY, account TEXT NOT NULL REFERENCES account(id),
    start TEXT NOT NULL, end TEXT NOT NULL, format TEXT NOT NULL, digest TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending','accepted','failed','superseded')),
    acceptedAt INTEGER, issue TEXT, replacedBy INTEGER REFERENCES attempt(id),
    corrects INTEGER UNIQUE REFERENCES attempt(id),
    UNIQUE (account, digest, format), UNIQUE (id, account)
  ) STRICT`,
  `CREATE TABLE classification (
    account TEXT NOT NULL REFERENCES account(id), version TEXT NOT NULL,
    assignments TEXT NOT NULL, merchants TEXT NOT NULL, PRIMARY KEY (account, version)
  ) STRICT`,
  `CREATE TABLE evidence (
    attempt INTEGER NOT NULL, account TEXT NOT NULL, reference TEXT NOT NULL,
    PRIMARY KEY (attempt, reference), FOREIGN KEY (attempt, account) REFERENCES attempt(id, account),
    FOREIGN KEY (account, reference) REFERENCES posting(account, reference)
  ) STRICT`,
  `CREATE TABLE inventory (
    date TEXT PRIMARY KEY, currency TEXT NOT NULL, expected TEXT NOT NULL, valuations TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE posting (
    account TEXT NOT NULL REFERENCES account(id), reference TEXT NOT NULL,
    date TEXT NOT NULL, amount INTEGER NOT NULL, description TEXT NOT NULL,
    PRIMARY KEY (account, reference)
  ) STRICT`
];

// Only a local harness supplies paths. Even a write must never create a missing workspace.
function connect(file: string, write: boolean) {
  const mode = write ? 'rw' : 'ro';
  return new DatabaseSync(pathToFileURL(file).href + '?mode=' + mode, { readOnly: !write });
}

export function createFinanceWorkspace(file: string) {
  closeSync(openSync(file, 'wx', 0o600));
  const db = connect(file, true);
  try {
    db.exec('BEGIN IMMEDIATE');
    for (const statement of schema) db.exec(statement);
    db.exec(`PRAGMA application_id = ${applicationId}; PRAGMA user_version = ${version}; COMMIT`);
  } finally {
    db.close();
  }
}

export function transaction<T>(file: string, write: boolean, run: (db: DatabaseSync) => T): T {
  const db = connect(file, write);
  try {
    db.exec('PRAGMA busy_timeout = 5000');
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    const definitions = db.prepare('SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name').all();
    if (db.prepare('PRAGMA application_id').get()?.application_id !== applicationId ||
        db.prepare('PRAGMA user_version').get()?.user_version !== version ||
        definitions.length !== schema.length || definitions.some((row, i) => row.sql !== schema[i])) {
      throw Error('Unsupported finance workspace');
    }
    const result = run(db);
    db.exec('COMMIT');
    return result;
  } finally {
    // Closing rolls back any transaction that failed before commit.
    db.close();
  }
}

// SQLite converts unpaired UTF-16 surrogates to replacement characters on binding.
function checkText(value: string) {
  if (typeof value !== 'string' || !value.isWellFormed()) throw Error('Invalid text');
}

export function storedAccount(db: DatabaseSync, id: string) {
  checkText(id);
  return db.prepare('SELECT * FROM account WHERE id = ?').get(id) as Account | undefined;
}

export function postings(db: DatabaseSync, id: string) {
  return db.prepare('SELECT * FROM posting WHERE account = ?').all(id) as Posting[];
}

export function readLedger(file: string, id: string) {
  return transaction(file, false, db => {
    const account = storedAccount(db, id);
    if (!account) throw Error('Unknown account');
    return ledger(account, postings(db, id));
  });
}

export function saveLedger(file: string, account: Account, rows: readonly Posting[]) {
  transaction(file, true, db => {
    const { id, currency, openingDate, opening } = account;
    const prior = storedAccount(db, id);
    if (prior && (prior.currency !== currency || prior.openingDate !== openingDate || prior.opening !== opening)) {
      throw Error('Conflicting account definition');
    }
    const history = postings(db, id);
    const book = ledger(account, [...history, ...rows]);
    if (!prior) {
      db.prepare('INSERT INTO account VALUES (?, ?, ?, ?)').run(id, currency, openingDate, opening);
    }
    insertPostings(db, id, history, book.postings);
  });
}

export function insertPostings(db: DatabaseSync, id: string, history: readonly Posting[], rows: readonly Posting[]) {
  const known = new Set(history.map(row => row.reference));
  const insert = db.prepare('INSERT INTO posting VALUES (?, ?, ?, ?, ?)');
  for (const row of rows) {
    if (known.has(row.reference)) continue;
    checkText(row.reference);
    checkText(row.description);
    insert.run(id, row.reference, row.date, row.amount, row.description);
  }
}
