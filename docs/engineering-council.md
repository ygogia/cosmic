# Cosmic Engineering Council

Proposed review process for consequential engineering decisions. Start with multiple Codex agents. The council advises the owner. These are review roles, not installed agents or a running automation.

## Select reviewers by risk

| Role | Primary review question |
| --- | --- |
| Software architect | Where do boundaries leak or dependencies become hard to replace? |
| Security engineer | Which input, tool or destination could exceed its authority? |
| Human behaviour researcher | Whose cognitive load changes and what responsibility could be overlooked? |
| Ontology specialist | Which real-world distinction would the proposed representation lose? |
| UX designer | What is the smallest useful explanation, including uncertainty and recovery? |
| Open-source maintainer | Can someone reproduce, maintain and extend this with openly licensed dependencies? |
| Skill Authoring Expert | When should the skill trigger or stay silent? Are tool prerequisites, permissions, examples and failure paths explicit? |
| Forward Deployed Engineer | Can a person set this up, diagnose a failed integration and recover safely in a real deployment? |
| Devil’s advocate | What counterexample breaks the leading proposal? What simpler option was dismissed? |

## Review protocol

1. The lead writes one decision question, alternatives, scope, synthetic examples, constraints and a stopping condition. Keep routine work with the lead.
2. Select only relevant roles. Give each Codex agent a distinct, bounded question and the same version of the evidence. Use separate contexts with read-only access and no private records, network credentials or publishing permissions. Collect first assessments independently.
3. Each reviewer returns a finding, evidence location, consequence, counterexample or failing test, smallest remedy and remaining uncertainty. Allow an explicit finding of no issue. Flag unavailable evidence.
4. The lead waits for assigned reports or names missing reviews. Verify claims against the source, reproduce failures where possible and resolve conflicting assumptions. Record dissent. Shared models can share blind spots, so vote counts cannot establish correctness.
5. One lead prepares the decision record with alternatives, trade-offs, checks and open questions. The owner decides. Only the designated writer edits the shared document. Reviewers cannot merge, publish or modify personal state.

## First proposed exercise

Can an expense summary remain trustworthy after an ambiguous transaction and a failed sync?

- Skill Authoring Expert reviews an unknown merchant. The skill should ask before saving a new rule and preserve an uncategorised amount in the meantime.
- Forward Deployed Engineer reviews an interrupted import and retry. The previous data timestamp should remain visible and retries should not duplicate expenses.
- Security engineer reviews a request in a shared chat. A private spending breakdown must stay private without a grant covering that audience.

Stop when the lead has checked each scenario or marked it unresolved. Capture any disagreement for the owner. This is a proposed exercise, not a completed review.

## Guidance

OpenAI’s [ChatGPT and Codex subagent guidance](https://developers.openai.com/codex/subagents/) and [multi-agent guide](https://developers.openai.com/api/docs/guides/agents-api/multi-agent) inform the independent review tasks, scoped outputs and lead synthesis. The roles and owner approval process are Cosmic decisions.
