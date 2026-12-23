# Cosmic

Cosmic is a project to automate everyday life administration through chat. The first integration targets OpenClaw. The core should run locally with open-source software and no hosted model requirement.

Imagine telling your assistant once, “Watch my upcoming EMIs.” When a salary payment slips, Cosmic should check the timing of other commitments and flag the first problem. It should explain which facts changed and what needs a decision.

## Status

**Current phase — 3. High-level architecture, under discussion.** The owner approved the [repository ground rules](CONTRIBUTING.md) and [product vision](docs/vision.md). The [project handoff](docs/handoff.md) and [candidate milestone](docs/milestone-01.md) preserve earlier proposals. No agent, account connection, or background monitor is active.

## Proposed architecture

- OpenClaw handles conversations, scheduling, model calls and delivery.
- A thin plugin exposes typed tools. Skills explain when to use them.
- The independent TypeScript core owns life arrangements, history, permissions and deterministic calculations.
- Adapters translate local records and regional services into the same events. India is the first target.

Use fictional fixtures only. Keep personal records outside the checkout. The release licence is still to be chosen.
