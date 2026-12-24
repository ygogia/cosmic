# Design notes and candidate scenarios

## Goal and decisions

Cosmic aims to reduce the effort of tracking commitments, preparing options and checking outcomes. The first milestone explores a proactive cash-flow warning delivered through an existing chat channel.

Start with one conversational agent and specialised tools. Use OpenClaw first. Keep the core usable from tests without a model or a gateway. Avoid a separate frontend, server and orchestration framework. MCP is a possible later interface.

## The design hypothesis

Categories like money and family help people browse, but a salary delay can affect school fees and travel simultaneously. Generic automation loops alone also lose who is responsible and why. Represent a continuing situation as a **life arrangement** linking people, roles, responsibilities, resources, evidence and events over time.

The candidate vocabulary covers identity, relationships, roles, possessions, resources, obligations, activities, aspirations, wellbeing, environment, events and memories. Treat these as hypotheses. Introduce types as examples demand them.

Employment replenishes funds and provides leave. Schooling sets fees and holidays. A trip consumes both money and leave. Relationships exist independently of these arrangements. Separate who benefits, who is responsible, who can see information and who may act.

Future examples include rent, utility renewals, elder care, household coordination, investments, tax paperwork, health administration, learning and rest. Test a non-financial case early. If a school pickup moves, an available adult still needs to accept a handoff.

## Implementation direction

Use TypeScript on Node. Consider Zod for boundaries, SQLite for durable facts and Vitest for tests. Choose versions against the OpenClaw SDK when implementing. Local inference via llama.cpp or Ollama is optional. Verify the model licence separately. No proprietary service should be mandatory.

OpenClaw owns scheduling and chat. Cosmic owns dated facts, sources, freshness, forecasts, action policies and deduplication. A model can explain a calculation but cannot change the underlying ledger. Begin read-only. Payments, bookings, messages to others and leave submissions are outside the initial scope.

Start with offline fixtures. Indian statement formats, UPI records, EPFO, tax documents and local calendars belong in adapters. Do not assume direct API access. Keep currencies and dates explicit.

## Proposed design review

Before finalising the schema, reviewers from psychology, household labour, economics, privacy, domain modelling, agent engineering and open-source maintenance should examine both fictional cases. Review findings should identify missed responsibilities, counterexamples, minimal remedies and failing tests. The decision record should preserve unresolved disagreements.

## Open decisions

Open decisions include the release licence, supported Node and OpenClaw versions, first chat channel, data retention rules and household sharing permissions.

## Reading

- [Household cognitive labour](https://www.allisondaminger.com/research)
- [OpenClaw plugin tools](https://docs.openclaw.ai/plugins/agent-tools)
- [Scheduled delivery](https://docs.openclaw.ai/automation/cron-jobs/delivery)
- [Local inference](https://docs.openclaw.ai/gateway/local-models)
