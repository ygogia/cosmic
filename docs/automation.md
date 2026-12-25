# Automation and events

An ongoing responsibility can outlive a chat session. A household may want advance warning of a loan payment shortfall whenever payday changes. A daily check and a payroll update can both trigger the same forecast. The household should receive one warning when the forecast changes materially.

This design specifies expected behaviour. The [local watch simulation](life-graph.md) demonstrates a subset with a manually supplied clock and a fake inbox. No scheduler or delivery channel is enabled by this document.

## Responsibilities and execution

A **responsibility** describes an outcome the person wants maintained. An **automation** defines when and how to evaluate it. A **skill** guides the agent through a task. A **tool** performs a specific operation, such as projecting balances. One responsibility can use several automations.

OpenClaw handles conversation, scheduling, agent execution and delivery. Cosmic stores the responsibility, evaluates events and conditions, checks permissions, tracks attempts and verifies outcomes. The initial design uses the runtime scheduler and persistent operational records. A separate workflow engine or event broker would add another service to operate before a need has been demonstrated.

## Creating and managing an automation

Before activation, the person can inspect the intended outcome, triggers, required information, evaluation rules, permitted actions and evidence of completion through chat. Include the destination, frequency and expiry where applicable.

- **Explicit request.** Translate the request into a reviewable plan. Clarify missing scope or authority before enabling it.
- **Suggestion by default.** Repeated requests may justify suggesting a recurring report when permitted history is available. A suggestion remains inactive until the person accepts it.
- **Standing delegation by exception.** Automatic creation requires an explicit, revocable grant covering creation, purpose, data, actions, destination and timing. A grant to run an existing check alone cannot authorise creating another. Changes outside the grant require fresh approval.

People can list, inspect, edit, pause, resume and remove automations through chat. Pausing blocks new runs and pending deliveries. Resuming requires valid permissions. Removal cancels future work, including retries. Revocation prevents further use of the withdrawn grant. Explain any blocked work without exposing protected data.

## Evaluation triggers

| Trigger | Example |
| --- | --- |
| Schedule | Check upcoming payments every morning in the household’s time zone. |
| Event | Recalculate after a verified change to payday. |
| Condition | Detect a balance crossing below the reserve threshold. |
| Forecast | Identify a projected shortfall before a payment falls due. |
| On demand | Answer a one-time question about next month’s cash flow. |

Schedules, events and requests start evaluations. Conditions and forecasts can produce follow-up work when the result changes. Keep projections separate from observed transactions. A one-time question creates no recurring job.

## Execution and recovery

1. Load the active responsibility and check its current version and grants before reading protected inputs. Ignore duplicate source events. Use separate run and outcome identifiers so different triggers can converge on the same alert.
2. Validate input dates and sources. If critical records are stale or missing, mark the check incomplete. Never report that funds are sufficient based on an incomplete check.
3. Compute the result deterministically where possible. If a model is unavailable, retain deterministic checks and use a permitted template for delivery. Defer steps that require interpretation.
4. Compare the result with the last known outcome. Persist the decision and any pending delivery before sending. Recheck active status, permissions and recipient immediately before each external action, including retries.
5. Record whether the channel accepted delivery. Acceptance does not establish that a person read the message. After interruption, reconcile uncertain delivery using a receipt or a channel-supported idempotency key. If neither is available, mark the outcome unknown and avoid blind retries.

Keep a minimal protected history of triggers, input references, rule versions, decisions and delivery status. A person should be able to ask why a message appeared, which information was used and whether a check actually ran.

## Attention and delivery

| Priority | Default handling |
| --- | --- |
| Critical | Immediate alert within the authorised escalation policy |
| Action required | Notify before the decision deadline |
| Informational | Daily digest |
| Routine | Weekly summary |
| Background | Record completion silently |

Respect quiet hours and personal preferences. Only an explicit exception can override quiet hours. Escalation cannot add an unauthorised recipient. Suppress unchanged alerts and permit a new warning after recovery and a subsequent breach. Distinguish a successful silent check from a missed run.

## Review scenarios

| Scenario | Expected outcome |
| --- | --- |
| A person asks for net worth every month. | Cosmic may propose a report. No job starts without acceptance or a matching creation grant. |
| A scheduled check and payday update both detect the same projected gap. | Both evaluations are traceable. Only one warning is queued for the same recipient and gap. |
| A private alert is queued during quiet hours and access is revoked. | The pending alert is blocked before delivery. |
| The service restarts after sending an alert but before recording a receipt. | Reconcile the attempt or flag uncertainty. Avoid sending a duplicate. |
| A statement import fails. | Report the last valid input date through an authorised route and mark the assessment incomplete. |

Open design questions include freshness limits, material change thresholds, retry budgets and retention periods. These depend on the responsibility and integration.
