# Deployment design

Cosmic targets a single person on a single host. Windows is the first development and test environment. A home server and a self-hosted virtual private server (VPS) are portability targets. None of these configurations has passed runtime tests yet.

## Host choices

| Host | Benefit | Constraint to verify |
| --- | --- | --- |
| Windows laptop | Uses an existing device without another service to administer | Sleep and shutdown interrupt scheduled work. Test resume, missed checks and duplicate delivery. |
| Home server | Can run while a laptop is offline | Test unattended restart, local backups and recovery from power loss. |
| Self-hosted VPS | Can operate independently of the home network | Assess hosting access, credential protection and recovery before placing private records there. |

Start with native Windows processes. Evaluate [WSL2](https://docs.openclaw.ai/platforms/windows) if a required gateway feature needs a Linux environment. A Windows process and a WSL process may have different filesystem and network boundaries. Test the actual pairing before claiming compatibility. Keep an open-source Linux deployment path independent of proprietary desktop tooling.

## Process and data boundaries

1. OpenClaw receives chat requests and schedules work. Its binding calls a narrow, authenticated local interface. The core has no public listener by default.
2. The Cosmic core verifies the caller, purpose and permissions, then returns only the result allowed for the destination. The gateway should have no direct access to private files or adapter credentials.
3. Keep Markdown notes, the SQLite database and protected state outside the source tree. Keep secrets outside ordinary exports. Treat derived indexes as private and rebuildable.

Two processes running with the same filesystem permissions can still read each other’s files. Before sensitive use, prove that the gateway cannot open the private data directory or retrieve core credentials, including through its tools. Evaluate separate operating-system identities or equivalent isolation. Use synthetic records until these controls have been tested.

## Technology choices

| Responsibility | Selection and rationale |
| --- | --- |
| Core and runtime binding | TypeScript on Node.js keeps a single toolchain while allowing independent core tests. |
| Skills and integration | Agent Skills documents and a thin OpenClaw plugin. Consider MCP only when another client requires it. |
| Personal knowledge | Markdown with YAML frontmatter keeps notes readable without Cosmic. Validate imported metadata as untrusted data. |
| Operational state and search | SQLite tables represent records and relationships. Rebuild derived indexes from source data. Verify [FTS5 availability](https://www.sqlite.org/fts5.html) in the selected build before relying on full-text search. |
| Validation and testing | Zod for input boundaries and Vitest for reproducible checks. |
| Packaging and CI | Use one workspace tool and lockfile. Prefer pnpm for multiple packages. Keep test commands runnable locally without GitHub Actions. |
| Server packaging | Optional OCI images for compatible container engines. Native installation remains available. |

The upstream licence references cover [TypeScript](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt) (Apache-2.0), [Node.js](https://github.com/nodejs/node/blob/main/LICENSE) (including third-party notices), [SQLite](https://www.sqlite.org/copyright.html) (public domain), and the MIT-licensed [OpenClaw](https://github.com/openclaw/openclaw/blob/main/LICENSE), [Zod](https://github.com/colinhacks/zod/blob/main/LICENSE), [Vitest](https://github.com/vitest-dev/vitest/blob/main/LICENSE) and [pnpm](https://github.com/pnpm/pnpm/blob/main/LICENSE). Verify exact releases, bundled components and transitive licences before adoption. No dependencies are pinned or installed by this design.

## Portability and recovery checks

- Select a maintained Node.js release compatible with the chosen OpenClaw SDK and [Vitest requirements](https://vitest.dev/guide/). Test installation from a clean Windows environment.
- Simulate an overdue check after sleep. Verify source freshness and current grants before resuming. Reconcile pending delivery before retrying. Report a missed check separately from a successful check with no alert.
- Restore a consistent backup of synthetic notes and records on a clean host. Rebuild indexes and compare record counts, links and projected balances. Rebind credentials and revalidate grants before enabling jobs. Disable the previous scheduler before activating its replacement.
- Confirm that notes remain readable without the application and that structured data can be exported without private keys or access tokens.

## Architecture review brief

Can the same design protect a private archive and recover delegated responsibilities across all three hosts? Use the [Engineering Council protocol](engineering-council.md) with two fictional cases.

1. A salary delay arrives while the laptop sleeps. A scheduled check and an import both detect the same shortfall on resume. Identify the minimum data needed and the evidence for a single warning.
2. A school pickup changes during migration to a home server. A sharing grant is withdrawn before a queued message is sent. Verify that a free calendar slot cannot assign responsibility and that neither host can deliver the revoked message.

Each review should identify a concrete failure, evidence, a minimal remedy and a reproducible check, or state that no issue was found. Record unresolved risks and dissent separately from verified behaviour.
