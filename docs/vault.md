# Local Markdown workspace

A synthetic vault can describe many more things than the fixed household example. The goal is to query reviewed structure without interpreting prose as code, consent or verified financial history. Keep real records out of the prototype.

## Acceptance checks

- [x] Parse a bounded flat YAML profile, accept Obsidian lists and reject unsupported structure, duplicate properties and invalid dates.
- [x] Rebuild typed links from Markdown alone. Reject ambiguous identities, missing or incompatible targets and inconsistent history.
- [x] Check a local grant before access and again before releasing a result or applying a change. Deny expired, revoked and out-of-scope requests.
- [x] Keep human and assistant proposals pending across restarts. Require a separate human decision, detect stale edits and preserve the original prose.
- [x] Reuse the household calculations on vault inputs. Withhold incomplete projections and distinguish an old pickup reply from current acceptance.
- [x] Run an isolated local conversation, restrict the model to choosing a read-only view and verify the filesystem mounts and absence of non-loopback network interfaces.

## Rebuild a workspace

Use the Node releases listed in package.json. Run these commands from the checkout with a new sample directory.

```sh
npm ci --ignore-scripts
mkdir -p .cosmic
node examples/vault.ts sample .cosmic/example
node examples/vault.ts check .cosmic/example
node examples/vault.ts path .cosmic/example event.salary event.deposit
node examples/vault.ts show .cosmic/example delayed
node --test "test/*.test.ts"
```

The sample is generated from the existing household inputs. A dedicated fictional vault following the same schema can replace the sample. Every command builds a fresh in-memory index. Deleting the index costs no source data. The version covers note contents and titles, independent of scan order. A salary connects to a deposit through a shared cash resource. A graph path is a connection and carries no authority.

The [reader](../adapters/vault/markdown.ts) uses [yaml](https://github.com/eemeli/yaml) under the ISC licence for native lists, quoting and duplicate-key checks. It accepts a flat subset with bounded headers, text, integers and string lists. Each note needs a unique ID, an allowed kind and its documented properties in the schema. Each non-editorial note links to its concept definition. For example, this definition has the filename Person.md.

```yaml
---
id: concept.person
kind: definition
version: 1
---
```

A person note can then use these properties.

```yaml
---
id: person.example
kind: person
concept: "[[Person]]"
---
```

Keep wikilinks in the named reference fields. Titles are unique across folders, ignoring case and Unicode composition. The [graph](../adapters/vault/graph.ts) checks their target types. Body text, proposed changes and links in prose cannot supply inputs to the calculations. Only Markdown files outside hidden directories participate. Visible symlinks, hard-linked files, ambiguous IDs, unknown fields and invalid targets block a rebuild. Use physical directories, regular files and a single trusted writer. The scan is bounded to 4,096 notes, 512 KiB per file and 32 MiB of Markdown.

## Scope and editing

The trusted local operator explicitly selects a synthetic folder and operation. The console models a short-lived grant for that command. It is intended for one OS user. Never give an agent shell access to this console, its state directory, or the Docker daemon. Never mount a personal vault. A person with direct filesystem access can bypass application policy.

The [access adapter](../adapters/vault/access.ts) takes a host-supplied session and live grant callback. It checks the principal, human or assistant role, operation rights, purpose, destination, vault, exact scope, expiration and revocation. A changed grant ID aborts an operation. The vault is one read boundary, including all synthetic stories. Grants constrain which results are released. There is no record-level tenant isolation or real identity verification. Keep different private owners separate.

An embedding can bind [vaultTool](../adapters/vault/answers.ts) to an authorised view or [proposalTool](../adapters/vault/edit.ts) to a single goal. The latter accepts only a suggested date. Both use the existing tool shape. The installed OpenClaw tools remain fixture-only until there is an authenticated host binding. To exercise a simulated assistant submission and human decision in separate processes, use the generated sample.

```sh
mkdir -m 700 .cosmic/review
node examples/vault.ts suggest .cosmic/example goal.draw 2027-02-15 .cosmic/review
# Copy the returned proposal ID after inspecting the submission.
node examples/vault.ts inspect .cosmic/example goal.draw PROPOSAL_ID .cosmic/review
node examples/vault.ts approve .cosmic/example goal.draw PROPOSAL_ID .cosmic/review
```

Use `propose` for a human draft or `reject` instead of `approve`. The assistant can never apply a draft through its binding. Pending proposals and outcomes persist in a separate plaintext SQLite journal. The only automated edit is the review date of an active goal. This metadata does not change its success criterion, advance its semantic revision, grant permissions or schedule a job. The YAML formatter may normalise property formatting. The Markdown body is preserved.

A changed workspace, different revision, mismatched result digest or revoked grant blocks approval. A temporary sibling file replaces the target after validation. The SQLite lock serialises cooperating reviewers. Obsidian and sync clients do not share that lock. Avoid concurrent writes or sync during approval. A crash between file replacement and journal commit can leave a pending decision. Inspect the actual note, reject stale drafts and submit a new proposal if necessary. The prototype does not implement cross-device transactions, trusted provenance, encrypted storage or deletion propagation.

## Isolated conversation

The optional Linux containers need a local Docker-compatible engine. The setup script uses curl, tar and shasum. It downloads the [Apache-2.0 Qwen3 0.6B Q8 model](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF) and [MIT llama.cpp release](https://github.com/ggml-org/llama.cpp/releases/tag/b13721) for ARM64 or AMD64. It checks the pinned SHA-256 digests before use. The model is approximately 639 MB. The build uses a digest-pinned Node image and Debian libgomp1, the GNU OpenMP runtime with its runtime library exception. Installation requires network access. No cloud account is required.

```sh
sh runtime/prepare.sh
node runtime/verify.ts .cosmic/example
node runtime/chat.ts .cosmic/example --commands
node runtime/chat.ts .cosmic/example --model "What happens if my salary arrives late?"
```

Omit the question for interactive chat. Type `exit` to finish. To skip the model download entirely, build only the calculator after installing YAML.

```sh
docker build --network=none -f runtime/Core.Dockerfile -t cosmic-vault:local .
node runtime/chat.ts .cosmic/example --commands
```

The operator grants the local demo access to six synthetic summary views. Literal view names bypass inference.

| View | Result |
| --- | --- |
| baseline | January projection for cash and leave |
| delayed | Late salary, reserve breach and projected gap |
| rescheduled | Late salary and later trip deposit |
| pickup | Whether the recorded reply matches the current pickup |
| goals | Aggregate counts across this fictional vault |
| workshop | Cost, attention, travel and uncovered time for the evening options |

January calculations require the sample’s exact resource and event identities. The [adapter](../adapters/vault/answers.ts) translates their validated properties into the existing household assessment. It checks completeness, units, evidence and dates. These are January 2027 scenarios evaluated as of 1 January. No payment or real pickup is confirmed. Transaction history and net worth remain in the separate finance workspace. No note updates the ledger.

The host runs one short-lived container per operation with no network, no image pulls, no extra capabilities, a read-only root, a non-root user and bounded memory, CPU, processes and temporary storage. Only the calculator sees the read-only test vault. Only the classifier sees the model and the question. The router accepts one allowlisted label. Unknown output returns a menu. Classification can be wrong, so check the view label or use an exact command. No unrestricted model answer, model-generated path, shell operation, network fallback or model-approved edit is supported.

The isolation check verifies the process identity, interfaces, capability mask, missing socket, filesystem and separate mounts. The host, installed images and local engine remain trusted. Runtime works offline after staging. Builds still depend on external package repositories. The checks do not establish safety for real records.
