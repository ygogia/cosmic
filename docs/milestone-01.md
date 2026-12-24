# First milestone — Will my commitments be covered?

Build a read-only chat answer from a fictional January 2027 household. No real bank, LLM or chat account is needed to test the core.

| Day | Arrangement | Change |
| --- | --- | --- |
| Opening | Household | INR 80,000 with INR 30,000 reserve and 3 leave days |
| 2 | Employment | INR +90,000 salary |
| 5 | Home loan | INR −35,000 EMI |
| 8 | School | INR −20,000 term fees |
| 10 | Holiday | INR −30,000 deposit |
| 21 | Holiday | −2 leave days |

## Acceptance criteria

- [x] Bootstrap TypeScript and a test runner. Encode the fixture using integer minor currency units, stable IDs and local dates. Track leave separately.
- [x] Project changes chronologically without mutating inputs. Apply debits before credits on tied dates. Baseline closes at INR 85,000 and one leave day with no breach.
- [x] Delay salary to 12 January. Detect the first reserve breach on 8 January at INR 25,000 and an unfunded INR 5,000 on 10 January. Model negative cash as a projected gap, never proof of payment.
- [x] Move the deposit to 13 January while retaining the delay. The gap disappears but the reserve breach remains. All three closing balances match.
- [x] Expose one read-only OpenClaw tool and a skill. Answer with dates, evidence and the first decision needed. Distinguish hypothetical and observed data.
- [x] Test scheduled delivery with a fake channel. Suppress duplicate alerts and report stale or missing inputs. Demonstrate no external action occurs.

## Verification scope

The [demo and tests](../README.md) use the Node.js test runner to avoid a separate build and test dependency for this fixture. OpenClaw CLI inspection checks plugin loading and skill discovery. The tool handler runs in automated tests. Live model routing, real delivery and persistent cross-host deduplication are outside this milestone.

The [model review](model.md) includes a school pickup counterexample. Tests cover revised times, mismatched collectors, declined handoffs and revoked sharing without sending any messages.
