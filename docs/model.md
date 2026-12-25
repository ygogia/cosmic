# Commitments and evidence

## Scope

The [life graph example](life-graph.md) connects the forecast and pickup to a care deadline using a shared vocabulary.

The first model covers a dated cash-flow forecast and a rescheduled school pickup. It separates projected resource changes from evidence of a person's commitment. A shared calendar, a positive balance and a note in a journal cannot establish permission.

| Concept | Financial example | Coordination example |
| --- | --- | --- |
| Arrangement | Employment | School pickup |
| Occurrence | January salary | Tuesday pickup |
| Revision | Pay date shifts from 2 to 12 January | Pickup moves from 15:00 to 13:00 |
| Resource or participant | Household cash or an employee's leave days | Coordinator and proposed collector |
| Evidence | Dated input with a source and observation status | Response tied to the current pickup revision |
| Authority | Permission to view a summary | Permission to share pickup details with a recipient |

## Invariants

- A forecast changes the date of an existing occurrence by stable ID. It never adds a second salary or edits baseline facts. A projected debit is no evidence of payment.
- Resource balances have independent owners, units and floors. Whole minor currency units avoid fractional arithmetic. Apply debits before credits on the same local date. Leave capacity alone cannot confirm leave approval.
- A coordinator remains responsible for arranging coverage until a collector accepts the current revision. Availability, an earlier acceptance or a decline leaves the new pickup uncovered. Revoking permission to send a message does not rescind an existing acceptance.
- A scheduled evaluation needs fresh inputs and a current grant. Multiple triggers may identify one issue. Track alert episodes separately from runs and check the destination again at dispatch.

## Design review

Three independent Codex reviews covered security and deployment, modelling and human factors, and skill design and maintenance. The main risks were duplicate obligations after a date change, confusing a reserve breach with a failed payment, and mistaking access for authority.

The first increment uses synthetic inputs and a closed set of scenarios. It defers a graph database, personal records and live delivery. This makes the calculations independently testable but leaves durable concurrency control, gateway isolation, authenticated identity and cross-host revocation unverified. A real sender must coordinate a single claim per episode and reconcile uncertain receipts before retrying.
