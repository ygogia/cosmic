# Cosmic architecture

The owner accepted this direction in phase 3. Implementation, council review and independent security testing are pending.

## 3.1 System boundaries

OpenClaw is the first runtime for conversations, skills, scheduling and delivery. An independent local Cosmic core owns personal state, calculations and permission checks. A scoped interface keeps the runtime replaceable. This adds an interface to maintain but avoids giving an agent direct access to the personal archive or building another runtime.

Start with existing chat surfaces. Prioritise minimalism, clarity and restraint. Surface the change that matters and offer detail on request. Any future native experience needs a separate decision.

## 3.2 Identity, authority and privacy

Start with one person. Each person owns their graph. People with different privacy expectations need isolated runtimes, storage and credentials. Sharing a household does not grant access. Share only a selected result or responsibility with an explicit recipient. Revocation stops future access but cannot recall prior disclosures.

Verify the caller and purpose, check the operation and data scope, compute the minimum result, then check the destination before releasing it. Deny ungranted access. Keep a protected, minimal audit trail. Reading, sharing and executing require distinct grants. Recheck permissions when scheduled work runs.

Local and cloud inference are choices. Apply disclosure checks before any model receives data. A core check cannot protect a message already sent to a provider by a chat runtime. Review the full input path, including chat history, logs and provider routing, before enabling sensitive use. Keep private storage outside agent file access. Treat imported notes and model output as data without authority.

## 3.3 Persistence

Use a Markdown-first hybrid. Files alone make concurrent operational updates difficult. A database alone would make personal knowledge harder to use without Cosmic.

| Information | Authoritative location |
| --- | --- |
| Preferences, context, journal and linked notes | Human-readable Markdown Second Brain |
| Transactions, dated events and automation state | Structured records |
| Grants, credentials and audit history | Protected policy, secret and audit stores respectively |

The Personal Life Graph interprets relationships across these sources using the shared Human Life Ontology. Indexes should be rebuildable. A note mentioning an EMI cannot update a verified balance or grant payment authority. Keep personal knowledge readable after uninstall and plan a portable export for structured records.

## Still open

Discuss intelligence and councils, then automation, adapters and deployment. Before sensitive use, resolve conflicting edits, deletion across indexes and backups, identity verification, isolation and review of provider disclosures. No database engine, model provider or graph schema has been selected.
