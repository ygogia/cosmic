import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { localDate } from '../src/project.ts';
import { append, storedAccount, transaction } from './finance-workspace.ts';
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
};

const select = 'SELECT id, account, start, end, format, status, acceptedAt, issue, replacedBy FROM attempt';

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
    db.prepare(`INSERT INTO attempt(account, start, end, format, digest, status)
      VALUES (?, ?, ?, ?, ?, 'pending') ON CONFLICT(account, digest) DO NOTHING`)
      .run(account, start, end, format, digest);
    const prior = db.prepare(select + ' WHERE account = ? AND digest = ?').get(account, digest) as Attempt;
    if (prior.start !== start || prior.end !== end || prior.format !== format) {
      throw Error('Conflicting statement scope');
    }
    if (replaceFailed !== undefined && !db.prepare(`SELECT 1 FROM attempt WHERE id = ?
        AND account = ? AND start = ? AND end = ? AND (status = 'failed' OR replacedBy = ?)`)
      .get(replaceFailed, account, start, end, prior.id)) throw Error('Invalid replacement');
    return { owner, id: prior.id };
  });

  try {
    return transaction(file, true, db => {
      const get = () => db.prepare(select + ' WHERE id = ?').get(id) as Attempt;
      const attempt = get();
      if (attempt.status === 'pending') {
        const rows = parseStatement(owner, csv, format);
        if (rows.some(row => row.date < start || row.date > end)) throw Error('Outside statement period');
        append(db, owner, rows);
        const link = db.prepare('INSERT INTO evidence VALUES (?, ?, ?)');
        for (const ref of new Set(rows.map(row => row.reference))) link.run(id, account, ref);
        db.prepare("UPDATE attempt SET status = 'accepted', acceptedAt = ? WHERE id = ?").run(Date.now(), id);
      }
      const result = get();
      if (replaceFailed !== undefined && result.status === 'accepted') {
        const changed = db.prepare(`UPDATE attempt SET status = 'superseded', replacedBy = ?
          WHERE id = ? AND (status = 'failed' OR replacedBy = ?)`).run(id, replaceFailed, id);
        if (!changed.changes) throw Error('Invalid replacement');
      }
      return result;
    });
  } catch (error) {
    // Do not include source text or filesystem/SQLite diagnostics in persisted failures.
    const reason = error instanceof Error ? error.message : '';
    const issue = /^(Invalid statement row at line \d+|Outside statement period|Conflicting reference)$/.test(reason)
      ? reason : 'Statement rejected';
    return transaction(file, true, db => {
      db.prepare("UPDATE attempt SET status = 'failed', issue = ? WHERE id = ? AND status = 'pending'")
        .run(issue, id);
      return db.prepare(select + ' WHERE id = ?').get(id) as Attempt;
    });
  }
}
