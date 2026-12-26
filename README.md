# Cosmic

Cosmic is a proposed open-source framework for managing everyday responsibilities through chat. Its local core is designed to work without a hosted model.

For example, a delayed salary payment could leave a household short before a loan instalment falls due. Cosmic would identify the earliest projected shortfall, explain which dates changed and flag any decision needed.

## Status

**Local synthetic prototype.** Chat views are read-only. An explicit human review can update a goal review date in a test vault. The [first milestone](docs/milestone-01.md) projects three fictional household scenarios. The [model](docs/model.md) distinguishes a reserve breach from an unfunded payment. The [product vision](docs/vision.md) describes longer-term goals. See [Contributing](CONTRIBUTING.md) for the review process.

The local [finance workspace](docs/finance-workspace.md) stores fictional statement history, confirmed category rules and dated inventories in SQLite. It compares spending and net worth across months. The chat demonstration runs offline with simulated permissions.

## Explore a Markdown workspace

Run `npm ci --ignore-scripts` before the full test suite or the [vault workflow](docs/vault.md). The YAML reader is the only added Node dependency. No model or Docker is required for the tests.

```sh
mkdir -p .cosmic
node examples/vault.ts sample .cosmic/example
node examples/vault.ts check .cosmic/example
node examples/vault.ts show .cosmic/example delayed
```

The sample command expects a new destination. Use a dedicated synthetic directory. The [offline conversation](docs/vault.md#isolated-conversation) can run a separate local classifier. The optional [Docker chat setup](docs/openclaw-chat.md) connects these summaries to OpenClaw and supports scheduled local checks. No vault tool is auto-enabled in OpenClaw.

## Explore a connected household

Run `node examples/life.ts --chat` to explore a [fictional life graph](docs/life-graph.md) through a local conversation. Type `overview`, `pickup` or `connections`. Compare `delayed` with `rescheduled` to see how a salary change affects school fees and travel. Type `help` for the remaining choices.

Run `node examples/life.ts --watch-demo` for a separate simulation of permission checks, deduplication and delivery to a local inbox. Interactive sessions save plaintext test state in temporary storage. No background job starts.

## Run the demo

Use Node.js 26.15.1 or a compatible version listed in package.json. The demo and tests use Node's built-in TypeScript support and test runner. The original forecast demo requires only Node. Install the locked YAML dependency once for the full suite.

```sh
node examples/demo.ts
node --test "test/*.test.ts"
```

With salary delayed to 12 January, school fees take the balance below reserve on 8 January. Moving the trip deposit to 13 January removes the funding gap on 10 January. All three scenarios close with the same balance.

## Finance demo

Run `node examples/finance.ts` for a separate fictional statement, category totals, dated net worth and a FIRE illustration. The [input formats and assumptions](docs/finance.md) describe how to interpret the results. No bank-specific integration or model access is required.

Add `--monitor` to simulate two spending checks against one temporary SQLite database. The second check suppresses a duplicate alert. No message leaves the device.

## Three-month spending comparison

Run `node examples/finance-chat.ts` to import three fictional statements into a temporary workspace and exercise a read-only tool with a simulated private conversation. Net spending falls from INR 1,100 in January to INR 600 in February and INR 300 in March. Add `--gap` to omit February and see the comparison withheld. Each run removes its own test database. The installed forecast plugin stays separate.

## Local storage demo

Run `node examples/local.ts` to create a temporary fictional workspace and print the three forecast summaries. To reopen it, pass only the generated folder name, for example `node examples/local.ts cosmic-demo-Ab12Cd`. The operating system may clean up temporary files.

The [storage experiment](docs/local-storage.md) keeps balances and occurrences in SQLite and creates a separate editable Markdown note. The files are plaintext. Use synthetic data only. The demo does not send records or notes to OpenClaw or a model.

## OpenClaw demo

The local plugin entry in `index.ts` registers `cosmic_forecast` and `cosmic_life`. The [household skill](skills/cosmic-life/SKILL.md) covers seven fictional views. The [forecast skill](skills/cosmic-forecast/SKILL.md) explains the three allowed inputs. In an isolated OpenClaw test profile, add the reviewed checkout to `plugins.load.paths`, allow `cosmic-forecast` and enable its entry. Check discovery with `openclaw plugins inspect cosmic-forecast --runtime --json` and `openclaw skills info cosmic-forecast --json`. Check the second skill with `openclaw skills info cosmic-life --json`. The tool list should include both names and both skills should be eligible.

The plugin processes fixture data only. It has no account access, persistent state or active scheduler. Delivery tests use an in-memory inbox. The deployment architecture below is a target for later work.

## [Architecture decisions](docs/architecture.md)

- OpenClaw handles conversations, scheduling, model calls and delivery.
- An independent local core exposes scoped capabilities and enforces permissions.
- A Markdown Second Brain and structured records support a private Personal Life Graph.
- [Adapters and extensions](docs/extensions.md) connect regional data sources to shared domain capabilities. India is the first target.

The proposed [Engineering Council workflow](docs/engineering-council.md) describes how specialists review design risks.

Use fictional fixtures only. Keep personal records outside the checkout. The release licence is still to be chosen.
