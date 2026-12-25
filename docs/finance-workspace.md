# Persistent finance workspace

**Goal.** Can someone ask “How did my spending change over the last three months?” after restarting Cosmic, without selecting the same statements again?

The [statement adapter](../adapters/statements.ts) can reconcile an import with postings the caller supplies. The [finance demo](../examples/finance.ts) builds that history in memory. The [storage experiment](local-storage.md) deliberately rejects changes to its fixed forecast. A separate finance workspace lets account history grow while keeping the forecast reproducible.

## What works today

The [SQLite adapter](../adapters/finance-workspace.ts) exposes three local operations for synthetic tests. The caller chooses a file in a private temporary directory outside the checkout.

| Operation | Behaviour |
| --- | --- |
| `createFinanceWorkspace(file)` | Create a new database exclusively. An existing file is never replaced. |
| `saveLedger(file, account, rows)` | Create or match one account and append validated postings in a single transaction. Exact repeats are harmless. Conflicting definitions or postings reject the entire write. |
| `readLedger(file, id)` | Reopen read-only, load that account's history and recalculate its balance in minor units. Missing accounts and incompatible workspaces fail without seeding. |

Run `node --test test/finance-workspace.test.ts test/ledger.test.ts` to check restart, isolation, validation and ordering. The [restart test](../test/finance-workspace.test.ts) runs a writer and a reader in separate processes. These balances reflect only the supplied postings.

## Scope

Start with one person, one local workspace and fictional records only. The local import accepts explicitly selected text. The simulated chat tool is read-only. The workspace has no bank connection, background checks, live delivery or payments. The existing forecast tool keeps its current inputs.

Use a separate, versioned SQLite database outside the checkout. Node's built-in binding already supports the storage experiment. A transaction can commit a whole import together, which would require additional coordination across editable files. Keep database access outside the domain calculations. Markdown notes, statement descriptions and model suggestions carry no authority.

This design assumes plaintext test storage. Real records require a separate review of caller identity, storage isolation, retention, recovery and provider access against the [deployment design](deployment.md).

## Three-month example

The fictional current account opens with INR 10,000 immediately before 1 January 2027. Each month has a separate statement. The amounts below are in rupees for readability. Store integer paise.

| Month | Postings | Net spending | Closing balance |
| --- | --- | ---: | ---: |
| January | Market purchase −1,000 (P1), unclassified purchase −100 (P2) | 1,100 | 8,900 |
| February | Refund +200 (R1) linked to P1, market purchase −800 (P3) | 600 | 8,300 |
| March | Travel purchase −300 (P4) | 300 | 8,000 |

Confirm a groceries rule for the market, link R1 to P1 and assign P4 to travel. January includes INR 100 uncategorised. February spending falls by INR 500, including the refund credited in February. A later assignment of P2 to household supplies changes the category breakdown and leaves the total unchanged.

Give a second account its own P1 purchase. It must neither conflict with the current account's P1 nor inherit its classifications. Report each account separately. A cash balance alone cannot establish net worth.

## Storage decisions and engineering review

The [engineering review](engineering-council.md) examined recovery, account identity and disclosure. All three reviewers supported a separate store with the safeguards below.

- **Reopening.** A schema version alone can match an unrelated database. Check the application ID, version and exact schema definitions before use. This rejects unexpected structures and requires deliberate versioning for schema changes. It cannot authenticate a file or distinguish two valid finance workspaces.
- **History.** A cached closing balance loses the original purchase needed to interpret a later refund. Rebuild from immutable postings keyed by account and reference. Validate the full account history under a write lock. In a manual interruption check, exiting before commit preserved the INR 9,000 balance after P1. Retrying P2 produced INR 8,900.
- **Ordering and identity.** At the largest safe opening balance, applying +1 before −1 overflows. Reversing the order succeeds. Use posting date then exact reference order for reproducible intermediate sums. This says nothing about actual intraday timing. Reject malformed Unicode before binding identifiers and descriptions because conversion can map distinct input strings to the same stored value.
- **Disclosure.** A ledger contains raw descriptions. The local harness keeps them outside the forecast plugin. The simulated chat binding checks grants before reading and again before releasing a minimal summary. Live destination identity and revocation remain unverified.

## Importing statements

The [import functions](../adapters/statement-history.ts) take selected CSV text for an existing account. Pass an object with `account`, `start`, `end`, `format` and `csv` to `importBatch(file, input)`. The [fixtures](../examples/statements.ts) show both formats. Inspect the returned status or call `importHistory(file, account)`. A pending or failed attempt cannot establish coverage. Replaying the same text with the same account and format resumes a pending attempt or returns the existing result. Changing its declared period is rejected. If a storage error interrupts the write after registration, the attempt stays pending. Retry the same input to finish it.

To correct an import, pass the latest failed attempt ID as the third argument to `importBatch`. The new attempt records that link before processing and must cover the same account and period. If the wrong format was selected, the same CSV can be retried under the correct parser using this link. An existing accepted statement cannot be reassigned to clear a later failure. Replaying a linked correction preserves its original result.

If a correction also fails, the earlier failures remain unresolved until a correction of the latest failure succeeds. The final commit links all the failures in that chain to the accepted statement. Partial replacements and changes to accepted postings are rejected. The new correction link changes the prototype schema. Use a fresh synthetic workspace. Older files are rejected without modification.

## Confirmed classifications

Use [confirmRules](../adapters/classifications.ts) from the local harness to store a complete snapshot of assignments, refund links and exact merchant matches. Choose a new version for each correction. The same version name can be used independently on two accounts. Read a specific snapshot with `readRules(file, account, version)`. Versions reproduce the classification choices against the available postings. Later statements can still change a report.

## Comparing months and valuations

[spendingHistory](../adapters/finance-reports.ts) takes a workspace file, account ID, rule version and inclusive first and last calendar months in YYYY-MM form. The read uses one database snapshot. It requires declared coverage from account opening through the last day requested and evidence for each posting. A gap, pending import, unresolved failure or calculation problem blocks the comparison. The latest relevant import time describes when data was accepted. It cannot establish freshness or prove the source was complete.

Each month shows net spending, category totals, closing balance and change in spending from the preceding month in the comparison. The first change is unspecified. Refunds count in their posting month. Calculations load the earlier history needed to check the purchase.

For a separate comparison, call `saveInventory` with the valuation date, currency, expected item IDs and values. Use `compareWorth` with two dates in chronological order. Each date is immutable. Both inventories must cover the same IDs in the same currency. The scope is supplied explicitly and can omit real-world assets or debts.

## Read-only conversation test

Run `node examples/finance-chat.ts` for the full example or add `--gap` to omit February. The [offline harness](../examples/finance-chat.ts) supplies a simulated caller, private destination, rule version and explicit permissions to read spending and release totals. The [binding](../adapters/finance-chat.ts) accepts only an account ID and two calendar months. It registers with a test double using the same tool shape as the forecast plugin.

[Access checks](../src/finance-access.ts) match the exact scope and recheck the grant and destination after calculation. Before releasing totals, the core requires one full calendar interval for every requested month in chronological order. A partial month, gap, duplicate or mismatched period blocks the entire comparison.

The response includes only the requested period, coverage limitation and permitted monthly amounts. It excludes categories, balances, raw postings and identifiers. A denied request returns no financial details. No job or outbound message is created. The test cannot establish the identity of a live OpenClaw caller.

## Import and reporting decisions

| Decision | Rationale and consequence |
| --- | --- |
| Use the [ledger](../src/ledger.ts) for sources with stable references. | Equal amounts on the same day can be separate purchases. A changed date, amount or description under an existing key rejects the batch. Keep projections separate from posted transactions. |
| Reconcile each batch against committed history inside one write transaction. | Concurrent imports must see each other's commits. Store the accepted batch's source format, account, declared period, import time and links to its postings. Discard raw CSV after parsing. Replaying an import cannot advance the declared period merely because it ran later. |
| Record a pending attempt before processing a batch. Mark it accepted in the same transaction as the postings or record failure after rollback. | A crash can leave an attempt pending. Flag pending and failed periods as incomplete across restarts, preserving the last successful import time. Use a safe failure reason and line number when available. Avoid raw rows and file paths in diagnostics. |
| Version confirmed classifications per account. | Keep prior versions available. An explicit posting assignment overrides an exact merchant rule. Correcting a category never edits the source posting. A source conflict needs separate resolution. |
| Calculate summaries on demand using the [finance rules](finance.md). | State the account, period, currency, data cutoff and rule version. Distinguish declared coverage from verified completeness. A posting date alone cannot establish coverage of a whole month. |

The existing CSV formats have no coverage fields. For this experiment the synthetic harness supplies inclusive statement dates separately. Reject postings outside that range. If dates are absent, have gaps or an affected import failed, identify the limitation and withhold a full-month comparison. A successful parse alone cannot prove a statement contains every transaction.

## Acceptance criteria

Work in order. Each group should be independently testable offline with synthetic data and the Node test runner.

### Accounts and ledger

- [x] Create two accounts with explicit IDs, currencies, opening dates and signed opening balances. Save January's postings, exit and reopen in a fresh process without seeding. Recover both accounts independently and reproduce the current account's INR 8,900 closing balance.
- [x] Reject conflicting account definitions, invalid dates, unsafe amounts and postings before opening. Opening a missing or incompatible workspace must fail without creating or replacing data. Creation is explicit.

### Statement imports

- [x] Use both existing statement formats. Import January through March, including an overlap. Reimport in a new process and recover exactly five current-account postings and INR 8,000. Preserve distinct references with equal dates and amounts.
- [x] Run two imports of the same batch concurrently. Verify one copy of each posting. Interrupt a write before commit. On restart, show the pending attempt with no partial postings or new accepted coverage. Retry that attempt successfully and verify it clears.
- [x] Submit a valid new posting followed by a conflicting reference or malformed row. Reject the whole batch, retain the last accepted data and surface an incomplete check after restart without exposing row contents.

### Classification and corrections

- [x] Persist confirmed rules, assignments and refund links. Reproduce the January breakdown before and after correcting P2 using the respective rule versions. Verify the second account remains unchanged.
- [x] Keep unmatched purchases visible. Block an expenditure total for an unclassified credit or an unmatched or excessive refund. A statement description that asks to change a rule must have no effect.

### Monthly comparisons

- [x] After restart, reproduce all three monthly totals and balances without reimporting. Reconcile categories to each total. In a separate workspace, omit February and verify the comparison identifies the gap and withholds March's closing balance. Import February and verify recovery.
- [x] For a separate net worth comparison, persist explicit dated inventories. With full ownership, January assets of INR 8,900 and debt of INR 2,000 yield INR 6,900. February assets of INR 8,300 and debt of INR 1,000 yield INR 7,300. Withhold the comparison for a missing liability, mixed currencies or mismatched valuation dates.

### Read-only chat access

- [x] Test a thin OpenClaw binding with a simulated caller and private destination. Return only the permitted summary, including dates and limitations. Accept no arbitrary path, query or write operation. Keep raw descriptions and source references out of the response.
- [x] Deny an ungranted account before reading it. Revoke access between calculation and release and verify that no details reach the destination. A one-time question must create no recurring work.

## Questions for review

- Should a combination of partial statements ever resolve a failed import? The current rule requires an explicit replacement covering the same period.
- How should a source correction supersede a posting while preserving prior reports and linked refunds? Until defined, reject conflicting references.
- Which caller and destination evidence can a live chat integration reliably supply? Keep the test binding synthetic until this is verified.

The interruption test forces a process exit before commit. Recovery from device loss and power failure remains unverified.
