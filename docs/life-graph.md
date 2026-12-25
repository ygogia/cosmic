# A connected household through chat

Can a person see which commitments need attention, understand the evidence and explore a change without modifying a commitment or sending a message?

## Scope and acceptance criteria

The reference household is fictional. The owner has one private conversation. Clocks, receipts and external events are simulated. Source connectors, real data, model routing and production deployment are outside this prototype.

- [x] Define a shared vocabulary and traversable graph for people, relationships, arrangements, responsibilities, resources, evidence and dated events. Reject dangling links, invalid dates and duplicate identity. Demonstrate links across work, education, housing, travel and care.
- [x] Evaluate projected money and leave, a revised pickup and a deadline with shared rules. Explain a change using dated evidence. Withhold conclusions on stale or incomplete inputs. Keep what-if revisions separate.
- [x] Save and reopen structured history with explicit revisions, safe concurrent updates and a separate editable Markdown note. Reject incompatible workspaces. Notes cannot create facts or grants.
- [x] Simulate a delegated responsibility. Require explicit activation and separate read and release rights. Record runs, deduplicate alerts after restart, allow recovery, honour quiet hours and block delivery after pause, removal, expiry or revocation.
- [x] Provide a bounded chat interface for inspecting the graph, priorities, reasons and hypothetical changes. Exercise the OpenClaw registration and an offline conversation. Reject unknown arguments and preserve the existing forecast tool.

## Try the conversation

Use Node as described in the [README](../README.md). No install, sign-in or model is required.

| Command | Result |
| --- | --- |
| `node examples/life.ts` | Read a short conversation covering pickup and two funding alternatives. |
| `node examples/life.ts --watch-demo` | Simulate activation, repeated checks, one private receipt and a pause. The temporary workspace is removed on exit. |
| `node examples/life.ts --chat` | Start a command-based conversation. Type `help` for choices. The session prints a reopen command with a generated folder name. |
| `node --test "test/*.test.ts"` | Run all tests, including the restart and permission cases. |

In an interactive session, try `pickup`, `connections`, `delayed`, `rescheduled` and `evidence`. The January 2027 household starts with Alex coordinating a care appointment for Lee and a school pickup for Sam. Lee's earlier reply concerns a previous pickup revision. Projecting a payday delay exposes a reserve breach and a later funding gap. Moving the trip deposit in the projection removes the gap. Neither question changes the saved plan.

To try a watch, enter `propose`, inspect the terms, then enter `accept`, `check` and `exit`. Reopen the session and enter `status`, `dispatch` and `inbox`. Try `pause` and `resume` to block and restore future checks. Either `remove` or `revoke` ends the simulation for that workspace. A new interactive session starts with no watch. The clock is fixed at 09:00 on 1 January 2027. Tests inject other clock values. There is no wall-clock scheduler.

The [OpenClaw skill](../skills/cosmic-life/SKILL.md) exposes only the seven read-only views through `cosmic_life`. It builds a fresh fictional example for every question. The local harness owns the simulated session, inbox and watch commands. A model cannot activate them through the plugin. The existing forecast tool and finance workspace remain separate.

## Model and boundaries

- **Vocabulary.** The [ontology](../src/life.ts) represents people, relationships, arrangements, role assignments, evidence, resources and revisions. Each responsibility has a coordinator, beneficiary and arrangement. A domain is a label on an arrangement. Behaviour follows the kind of dated event. A new domain can reuse a movement, handoff or deadline without introducing a country or provider into the core.
- **Connections.** Typed references are the authoritative graph. Traversal derives edges at read time instead of maintaining a second graph store. Dependency paths follow responsibilities, events and resources. The full graph also links people and evidence. A shared document or coordinator alone cannot explain a resource dependency.
- **Evidence.** The [checks](../src/commitments.ts) reuse the forecast and handoff rules. Missing, future and expired evidence prevent a complete result. Planned movements remain projections. A deadline needs observed completion evidence for the same revision. A new pickup time invalidates an older reply. Relationships do not create grants.
- **Persistence.** The [local store](../storage/life.ts) appends validated JSON snapshots to SQLite with an expected version under a write lock. Whole snapshots simplify history at the cost of repeated data. A reply can arrive without changing the pickup terms. An edit to those terms requires a new revision. The editable Markdown file stays outside the calculation and permission paths. Interactive sessions use plaintext in temporary storage and may be cleaned up by the operating system.
- **Authority.** The [simulation](../src/delegation.ts) takes a private caller context and explicit rights from the trusted harness. One owner can inspect the full fictional graph. Read, release, management and execution rights are checked independently. The demo does not authenticate real people. Consent to the simulated watch is distinct from authority to make payments, contact someone or book leave.
- **Recovery.** A local transaction commits the watch, run history and simulated receipts together. Schedule and change events can converge on one alert. A new snapshot invalidates a queued result until the next check. An incomplete check cannot establish recovery. A complete clear check ends an episode. The fake inbox has no external send step. Real delivery would need a separate receipt and reconciliation protocol.

## Limits and open questions

The fixture tests one owner and one whole-household watch, fixed quiet hours and one local clock. It cannot establish operating system isolation, gateway authentication or reliable external delivery. Keep all inputs fictional. Before adding personal records, decide how to restrict access to a subset of the graph, retain and delete history, handle time zones and reconcile a remote delivery interrupted before acknowledgement. The [deployment design](deployment.md) describes additional isolation and recovery checks.
