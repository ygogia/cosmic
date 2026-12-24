# Cosmic

Cosmic is a proposed open-source framework for managing everyday responsibilities through chat. Its local core is designed to work without a hosted model.

For example, a delayed salary payment could leave a household short before a loan instalment falls due. Cosmic would identify the earliest projected shortfall, explain which dates changed and flag any decision needed.

## Status

**Architecture design.** This repository contains the [product vision](docs/vision.md), [design notes](docs/handoff.md) and [first milestone](docs/milestone-01.md). No working agent, account integration or background monitor is available. See [Contributing](CONTRIBUTING.md) for the review process.

## [Architecture decisions](docs/architecture.md)

- OpenClaw handles conversations, scheduling, model calls and delivery.
- An independent local core exposes scoped capabilities and enforces permissions.
- A Markdown Second Brain and structured records support a private Personal Life Graph.
- [Adapters and extensions](docs/extensions.md) connect regional data sources to shared domain capabilities. India is the first target.

The proposed [Engineering Council workflow](docs/engineering-council.md) describes how specialists review design risks.

Use fictional fixtures only. Keep personal records outside the checkout. The release licence is still to be chosen.
