import type { DatabaseSync } from 'node:sqlite';
import { type Classification, type Rules } from '../src/finance.ts';
import { storedAccount, transaction } from './finance-workspace.ts';

function label(value: string) {
  if (typeof value !== 'string' || !value.trim() || !value.isWellFormed()) throw Error('Invalid rule label');
  return value;
}

function classification(rule: Classification): Classification {
  switch (rule.kind) {
    case 'purchase': return { kind: rule.kind, category: label(rule.category) };
    case 'refund': return { kind: rule.kind, purchase: label(rule.purchase) };
    case 'income': case 'card-payment': case 'transfer': return { kind: rule.kind };
    default: throw Error('Invalid classification');
  }
}

// Only the local harness can confirm a complete rules snapshot. Imports have no write path here.
export function confirmRules(file: string, account: string, rules: Rules) {
  transaction(file, true, db => {
    if (!storedAccount(db, account)) throw Error('Unknown account');
    const assignments = Array.from(rules.assignments, ([ref, rule]) => [label(ref), classification(rule)]);
    const merchants = Array.from(rules.merchants, ([name, category]) => [label(name), label(category)]);
    db.prepare('INSERT INTO classification VALUES (?, ?, ?, ?)')
      .run(account, label(rules.version), JSON.stringify(assignments), JSON.stringify(merchants));
  });
}

export function rulesFor(db: DatabaseSync, account: string, version: string): Rules {
  const row = db.prepare('SELECT assignments, merchants FROM classification WHERE account = ? AND version = ?')
    .get(label(account), label(version));
  if (!row) throw Error('Unknown rule version');
  return {
    version,
    assignments: new Map(JSON.parse(String(row.assignments))),
    merchants: new Map(JSON.parse(String(row.merchants)))
  };
}

export function readRules(file: string, account: string, version: string) {
  return transaction(file, false, db => rulesFor(db, account, version));
}
