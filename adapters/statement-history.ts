import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { localDate } from '../src/project.ts';
import { ledger } from '../src/ledger.ts';
import { insertPostings, postings, storedAccount, transaction } from './finance-workspace.ts';
import { parseStatement, type StatementFormat } from './statements.ts';

export type Statement = {
  account: string;
  start: string;
  end: string;
  format: StatementFormat;
  csv: string;
};

export type Attempt = Omit<Statement, 'csv'> & {
  id: number;
  status: 'pending' | 'accepted' | 'failed' | 'superseded';
  acceptedAt: number | null;
  issue: string | null;
  replacedBy: number | null;
  corrects: number | null;
};

const select = 'SELECT id, account, start, end, format, status, acceptedAt, issue, replacedBy, corrects FROM attempt';

export function attempts(db: DatabaseSync, account: string) {
  return db.prepare(select + ' WHERE account = ? ORDER BY id').all(account) as Attempt[];
}

export function importHistory(file: string, account: string) {
  return transaction(file, false, db => {
    if (!storedAccount(db, account)) throw Error('Unknown account');
    return attempts(db, account);
  });
}

// A separate commit makes an interruption visible even if parsing or the write never completes.
export function importBatch(file: string, input: Statement, replaceFailed?: number) {
  const { account, start, end, format, csv } = input;
  if (localDate(start) > localDate(end) || !['signed', 'india'].includes(format) ||
      typeof csv !== 'string' || !csv.isWellFormed()) throw Error('Invalid statement input');
  const digest = createHash('sha256').update(csv).digest('hex');
  const { owner, id } = transaction(file, true, db => {
    const owner = storedAccount(db, account);
    if (!owner || start < owner.openingDate) throw Error('Invalid account or period');
    const matches = db.prepare(select + ' WHERE account = ? AND digest = ?').all(account, digest) as Attempt[];
    const prior = matches.find(a => a.format === format);
    if (prior) {
      if (prior.start !== start || prior.end !== end) throw Error('Conflicting statement scope');
      // A replay may resume its original correction, never claim a different failure.
      if (replaceFailed !== undefined && prior.corrects !== replaceFailed) throw Error('Invalid replacement');
      return { owner, id: prior.id };
    }
    if (replaceFailed !== undefined) {
      const target = db.prepare(`SELECT 1 FROM attempt WHERE id = ? AND account = ? AND start = ?
        AND end = ? AND status = 'failed' AND NOT EXISTS (SELECT 1 FROM attempt WHERE corrects = ?)`)
        .get(replaceFailed, account, start, end, replaceFailed);
      if (!target) throw Error('Invalid replacement');
    }
    // Identical bytes under another parser require an explicit retry of that failed parse.
    if (matches.length && !matches.some(a => a.id === replaceFailed)) throw Error('Conflicting statement scope');
    const row = db.prepare(`INSERT INTO attempt(account, start, end, format, digest, status, corrects)
      VALUES (?, ?, ?, ?, ?, 'pending', ?)`).run(account, start, end, format, digest, replaceFailed ?? null);
    return { owner, id: Number(row.lastInsertRowid) };
  });

  try {
    return transaction(file, true, db => {
      const get = () => db.prepare(select + ' WHERE id = ?').get(id) as Attempt;
      const attempt = get();
      if (attempt.status !== 'pending') return attempt;

      const history = postings(db, account);
      let rows;
      let book;
      // Only deterministic input checks can reject a file. Storage errors roll back to pending.
      try {
        rows = parseStatement(owner, csv, format);
        if (rows.some(row => row.date < start || row.date > end)) throw Error('Outside statement period');
        book = ledger(owner, [...history, ...rows]);
      } catch (error) {
        const reason = error instanceof Error ? error.message : '';
        const issue = /^(Invalid statement row at line \d+|Outside statement period|Conflicting reference)$/.test(reason)
          ? reason : 'Statement rejected';
        db.prepare("UPDATE attempt SET status = 'failed', issue = ? WHERE id = ?").run(issue, id);
        return get();
      }
      insertPostings(db, account, history, book.postings);
      const link = db.prepare('INSERT INTO evidence VALUES (?, ?, ?)');
      for (const ref of new Set(rows.map(row => row.reference))) link.run(id, account, ref);
      db.prepare("UPDATE attempt SET status = 'accepted', acceptedAt = ? WHERE id = ?").run(Date.now(), id);

      // A correction can itself fail. Resolve its predecessors only once a full retry succeeds.
      let failed = attempt.corrects;
      while (failed !== null) {
        const previous = db.prepare(`UPDATE attempt SET status = 'superseded', replacedBy = ?
          WHERE id = ? AND status = 'failed' RETURNING corrects`).get(id, failed);
        if (!previous) throw Error('Invalid replacement');
        failed = previous.corrects as number | null;
      }
      return get();
    });
  } catch {
    throw Error('Statement import interrupted');
  }
}
