# Cosmic architecture

Cosmic separates the chat runtime from the local core that controls access to personal information. The [local prototype](life-graph.md) exercises a fictional graph and simulated permissions. Live deployment and isolation are unverified.

## System boundaries

The [deployment design](deployment.md) describes how to run the gateway and core on one machine, starting with Windows. It also defines portability and recovery checks for future server deployments.

OpenClaw is the first runtime for conversations, skills, scheduling and delivery. An independent local Cosmic core owns personal state, calculations and permission checks. A scoped interface keeps the runtime replaceable. This adds an interface to maintain but avoids giving an agent direct access to the personal archive or building another runtime.

Start with existing chat surfaces. Prioritise minimalism, clarity and restraint. Surface the change that matters and offer detail on request. Any future native experience needs a separate decision.

## Identity, authority and privacy

Start with one person. Each person owns their graph. People with different privacy expectations need isolated runtimes, storage and credentials. Sharing a household does not grant access. Share only a selected result or responsibility with an explicit recipient. Revocation stops future access but cannot recall prior disclosures.

Verify the caller and purpose, check the operation and data scope, compute the minimum result, then check the destination before releasing it. Deny ungranted access. Keep a protected, minimal audit trail. Reading, sharing and executing require distinct grants. Recheck permissions when scheduled work runs.

Local and cloud inference are choices. Apply disclosure checks before any model receives data. A core check cannot protect a message already sent to a provider by a chat runtime. Review the full input path, including chat history, logs and provider routing, before enabling sensitive use. Keep private storage outside agent file access. Treat imported notes and model output as data without authority.

## Persistence

Use a Markdown-first hybrid. Files alone make concurrent operational updates difficult. A database alone would make personal knowledge harder to use without Cosmic.

| Information | Authoritative location |
| --- | --- |
| Preferences, context, journal and linked notes | Human-readable Markdown Second Brain |
| Transactions, dated events and automation state | Structured records |
| Grants, credentials and audit history | Protected policy, secret and audit stores respectively |

The Personal Life Graph interprets relationships across these sources using the shared Human Life Ontology. Indexes should be rebuildable. A note mentioning an EMI cannot update a verified balance or grant payment authority. Keep personal knowledge readable after uninstall and plan a portable export for structured records.

## Proposed division of responsibility between code and models

### Deterministic operations

Run calculations and permission checks without a model. Preserve input dates, sources, assumptions and rule versions so a result can be reproduced. Flag missing inputs. Use fixed rounding rules and separate currencies unless a dated conversion rate is supplied.

| Operation | What must be explicit |
| --- | --- |
| FIRE number (financial independence, retire early) | For a simple scenario, divide annual spending funded by the portfolio by a user-selected positive annual withdrawal rate expressed as a fraction. Show both inputs. The result is a scenario estimate, never a guarantee or an automatically selected rate. |
| Net worth | Subtract liabilities from assets at a stated valuation date. Account for ownership shares, missing valuations and duplicate records. |
| Expenditure | Show the reporting period and treatment of refunds, internal transfers, card repayments and duplicate imports. |
| Grouping by category | Apply confirmed assignments and versioned rules. Include an uncategorised bucket and reconcile all groups to the expenditure total. |
| Other checks | Compute EMIs, reconcile balances, detect calendar conflicts, monitor deadlines, check budgets and enforce permissions. |

Example for review in one period, in INR. A grocery purchase of 1,000, a linked refund of 200, an internal transfer of 500 and an unknown purchase of 100 produce net expenses of 900. Groceries contribute 800 and uncategorised expenses contribute 100. A model suggestion alone cannot change those totals or the category assignment.

### Conversation and deliberation

One conversational agent interprets requests, suggests classifications and explains computed results. Treat extracted facts as candidates until validated. If the inputs change, rerun the calculation.

Use the [Engineering Council](engineering-council.md) to challenge consequential project choices. A separate personal council could compare trade-offs for an individual using minimal authorised context. Neither council can grant permissions or execute decisions. No personal data enters engineering reviews.

## Automation and events

OpenClaw schedules work and delivers messages. Cosmic determines whether a delegated responsibility still applies, checks permissions, evaluates current evidence and verifies the outcome. The [automation lifecycle](automation.md) covers activation, retries, revocation and notification policy.

## Open questions

How should Cosmic resolve conflicting edits, propagate deletions through indexes and backups, verify identity and isolate private records? How can users inspect provider disclosures? The SQLite binding, provider and graph schema remain open.
