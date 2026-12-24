# Local storage experiment

The synthetic January forecast must survive a restart without adding a database dependency to the OpenClaw tool. The local demo uses Node's built-in SQLite binding and a separate Markdown note. The plugin keeps its existing fixed inputs and has no path argument.

## Acceptance criteria

- Store the opening balances, resource ownership and five scheduled occurrences in one transaction. Reopening the same workspace must preserve all three forecasts without duplicating entries.
- Create a readable Markdown note once. Reopening the workspace preserves edits. Text in that file cannot grant access or alter a calculation.
- Reject an unknown schema or a changed fixture rather than silently replacing it. Missing rows must never produce an all-clear.
- Keep the demo outside the checkout. Print only the demo location and computed results. No model, network, scheduler or messaging client participates.

## Limits

The fixture is immutable and versioned. Comparing it with the bundled source catches accidental changes, but provides no authentication. The database and note are plaintext. This experiment does not isolate operating-system accounts, implement encrypted backups or authorise access to real financial records. Use only fictional examples. A future importer needs separate consent, validation and a tested storage boundary.
