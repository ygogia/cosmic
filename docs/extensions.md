# Adapters and extensions

A contributor adding support for a bank statement format should be able to test the parser with a synthetic file, without running OpenClaw, selecting a model or accessing anyone’s financial records.

## Design

Cosmic defines lightweight contracts for adapters and domain capabilities. OpenClaw hosts the first chat integration through its existing plugin and skill mechanisms. Keeping runtime bindings in a thin plugin lets another client reuse the same operations. The trade-off is that the binding must be tested against both the runtime and the Cosmic contract.

Putting financial logic inside OpenClaw plugins would tie importers to one host. Building a separate Cosmic plugin runtime would duplicate loading, packaging and discovery work. The initial design keeps extensions in the repository and defers a marketplace, a custom loader and independent distribution.

| Component | Responsibility | Example |
| --- | --- | --- |
| Adapter | Interpret a source format and preserve evidence | Read a selected Indian bank statement |
| Domain tool | Compute a reproducible result | Total expenses by category |
| Runtime plugin | Expose scoped Cosmic operations to OpenClaw | Register an expense summary tool |
| Skill | Describe when to call tools and how to explain incomplete results | Review monthly spending |
| Automation | Evaluate a responsibility when a trigger fires | Report a material change in expenditure |
| Domain pack | Group related tools, skills and automation definitions | Personal finance |
| Regional pack | Group local formats and conventions | Indian statement readers and calendar data |

Packs are optional groupings. Installing a pack grants no data access and activates no recurring work.

## Contract boundaries

An adapter declares its supported input formats and versions, required access, output meaning and failure modes. It receives only authorised input and returns candidate records, source references and diagnostics. It cannot grant permissions, modify the ledger directly or interpret text in a document as an instruction.

A domain capability declares its inputs, result, possible side effects and required permissions. The core validates records, checks authority, handles duplicates and limits output to the authorised audience. Regional formats and runtime-specific objects stay outside the core. Exact schemas and compatibility rules remain open.

For example, a person selects one statement for import. The adapter parses dates, currency and amounts using the declared format. If a date is ambiguous, the adapter reports the affected row. The core keeps the import visibly incomplete. A spending summary must disclose that limitation. The model needs only the permitted summary, and the reader needs no bank credentials or network access.

## Trust and integration selection

Prefer local imports and explicitly selected documents. For ongoing access, evaluate granular read-only APIs and scoped event subscriptions against the minimum information needed. Reject disproportionate privileges, requests for banking passwords and interception of one-time codes. Require a separate security review for broader access.

Each extension must disclose its data access, network destinations, retention, dependencies, licences, supported versions and external actions. Declarations document intent. Enforcement requires actual runtime and operating-system restrictions.

[Native OpenClaw plugins](https://docs.openclaw.ai/plugins/architecture) run in the host process. Only reviewed, trusted binding code belongs there. Keep private storage and credentials beyond the host’s direct reach. Do not load untrusted community code into the gateway or core. Support for such code depends on a tested isolation design.

## Portability and verification

Use the [Agent Skills format](https://agentskills.io/home) for reusable instructions. Document required tools and host-specific features. A compatible file format alone cannot guarantee that a different host provides equivalent tools or permissions. Consider an MCP binding when another client needs it. Every binding must pass the same core permission checks.

Before claiming compatibility, test a valid synthetic input, an unsupported version, an ambiguous row, a duplicate import and revoked access. Verify the parser independently of the host, then confirm the binding exposes only authorised results. These are design requirements. No adapter or cross-runtime compatibility has been verified yet.
