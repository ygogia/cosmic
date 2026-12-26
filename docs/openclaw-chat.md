# Local OpenClaw chat

Use a dedicated fictional vault with a single trusted operator on Docker Desktop for Mac. OpenClaw supplies the browser chat, session storage and scheduler. Cosmic exposes the six [read-only summaries](vault.md#isolated-conversation) through a private chat-completions endpoint. There is no hosted provider or external channel in this configuration.

## Start

Use Node and Docker Compose v2 from the repository root. Install the dependencies and run `sh runtime/prepare.sh` as described in the [offline setup](vault.md#isolated-conversation). The commands below assume the synthetic sample already exists. Change the sample variable to use another absolute path to a test vault.

```sh
export COSMIC_SAMPLE="$PWD/.cosmic/example"
node examples/vault.ts check "$COSMIC_SAMPLE"
node runtime/setup-chat.ts
docker compose -f runtime/compose.yaml up -d
docker compose -f runtime/compose.yaml ps
```

Wait for the gateway to become healthy. The first image download and startup can take several minutes. Run `node runtime/open-chat.ts` to open a [single-use administrator link](https://docs.openclaw.ai/web/dashboard) in the default browser. Only open this on a trusted machine. The paired browser can return to [chat](http://127.0.0.1:18789/) directly. Do not share sign-in links, Docker configuration dumps, logs or local state.

Try “What happens if my salary arrives late?” and check for a fictional ₹5,000 gap on 10 January 2027. Try `goals` for a count by status. Each answer reads the vault again. Ask one self-contained question at a time. The local model only classifies the current question and may choose the wrong view. Use exact labels for repeatable answers. A malformed vault withholds the result. OpenClaw may report a provider error in that case.

## Optional scheduled checks

These commands create real recurring jobs. Run once per profile. Check [Automations](http://127.0.0.1:18789/automations) first to avoid duplicates. The clock follows Asia/Kolkata. Each run reads a fictional scenario and stores a local result. It does not advance the scenario date, schedule goal reminders or send messages.

```sh
docker exec cosmic-chat-gateway-1 openclaw cron add --name 'Cosmic · morning forecast' \
  --cron '0 9 * * *' --tz Asia/Kolkata --exact --session isolated --tools "" \
  --light-context --message 'COSMIC_DEMO_VIEW=baseline' --no-deliver
docker exec cosmic-chat-gateway-1 openclaw cron add --name 'Cosmic · weekly goals' \
  --cron '0 10 * * 1' --tz Asia/Kolkata --exact --session isolated --tools "" \
  --light-context --message 'COSMIC_DEMO_VIEW=goals' --no-deliver
```

Explicitly disable tools for each job. The gateway rejects a wildcard tool request when the agent has no tools. Use Automations to run, inspect or pause a job. A queued request only confirms acceptance. Check the finished run for a successful summary and no delivery. Keep the Mac awake with Docker running at the scheduled time. If concurrent CLI operations encounter a SQLite lock, let the active operation finish and inspect the saved jobs before retrying.

Run `docker compose -f runtime/compose.yaml stop` with the same sample variable to stop chat and scheduling. Use `up -d` to resume. State, paired devices, secrets, logs and jobs persist under the ignored `.cosmic` directory. Setup preserves existing settings.

## Boundaries and verification

The [Compose file](../runtime/compose.yaml) pins the official MIT-licensed OpenClaw image. A TCP relay publishes only 127.0.0.1 port 18789 because Docker Desktop may not publish a port directly from an internal bridge. The relay has an external network interface and a fixed gateway destination. The gateway, summary provider and classifier use only internal bridges. None mounts the Docker socket. Only the summary provider mounts the test vault, read-only. Only the classifier mounts model files. The gateway has writable private state, with its operator terminal, agent tools and browser automation disabled.

The provider key grants access to every synthetic view. A fixed view marker selects from the same six choices as chat. It confers no extra permission. Trust the local host, Docker operator and paired administrator. The browser can change OpenClaw settings. Keep real personal data out of this environment.

Run `npm test` with loopback binding available. The [transport tests](../test/openclaw.test.ts) cover authentication, streaming, message extraction, scoped routing and revoked inference. Browser pairing, local model selection and scheduled run history require separate live checks.
