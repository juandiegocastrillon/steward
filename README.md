# Claude Steward prototype

Claude Steward is a product concept: an agent that watches a team's product experiments, predicts where each one will land at 90 days, and makes the launch, extend, tweak, kill or ask call, with a confidence it can be held to. This repo is its working prototype. How it is built is in the [technical spec](docs/specs/prototype-technical-spec.md).

**Live:** https://steward-ruddy-eight.vercel.app (no sign-in; each browser gets its own world)

**Status:** the full prototype is live: the simulator, the scripted Monitor and decision agents, the Home, Decision and Setup screens, the Audit, Trust analytics and the backtest. The [build plan](docs/plans) has one plan per step.

## What it demonstrates

The proposal argues that the hard part of running experiments is not computing a p-value but judging what the numbers mean, and that a team will only hand that judgment to Claude once it can see Claude's track record. The prototype shows the product's shape:

- **A simulated company.** "Fieldnote", a fictional B2B note-taking SaaS, runs six A/B tests. Each hides a known true effect and a planted trap: a novelty effect, a segment-only win, a guardrail breach that shows only in support tickets, a latency regression, and a lucky streak that crosses p < 0.05 early.
- **Claude's calls.** Monitor flags anomalies as days pass. The decision agent predicts the 90-day rate on the primary metric, then calls launch, launch to one segment, extend, tweak, kill or ask, with its checks, confidence and what would change its mind.
- **Ask or Auto, per experiment.** In Ask mode the call waits for the person named in "who to ask", who agrees or overrides with a reason. In Auto mode Steward changes the (simulated) feature flag itself, but only inside the experiment's permissions and confidence threshold, and never where a workspace rule forces Ask. These checks run in code.
- **An Audit and Trust analytics.** Skip 90 days reveals what really happened, and the Audit measures each call's outcome at 30 and 90 days and scores it against the 90-day result. Trust analytics shows, by kind of experiment, how often Claude's calls held up at 90 days on 24 past experiments and the live ones, what it caught and missed, how often the team overrode it and who was right, and where its record is strong enough to suggest Auto.

**The agents are scripted.** Their alerts and recommendations are hand-written responses keyed to the experiment and the simulated day, and no Claude API call is made. The prototype demonstrates the product around the agent (trust, permissions, the Audit), not live model quality. The scripts are honest: Claude gets 5 of the 6 live experiments right, and its one miss is a low-confidence call.

## Suggested 5-minute tour

1. Open the live link. Your world opens on day 4 of the experiments.
2. On **Home**, use the Simulator bar (the dashed box at the top) to **Advance a day** a few times and watch the Monitor feed.
3. Around day 5, **Dark mode default** looks like a significant win. Use **Ask Claude now** (Decision agent) on it, and its Decision page shows why Claude says extend.
4. Open **New pricing page** after day 9 and check the tickets guardrail and the workspace rule that forces Ask.
5. Advance to day 14. **Onboarding checklist v2** is in Auto mode, so Claude launches it on its own; the other calls wait for you to **Agree** or **Override**.
6. **Skip 90 days** opens **Trust analytics**, with every call scored against what really happened.
7. **Reset** puts your world back to the start. Nobody else sees your world.

## Run it locally

Needs Node 24 (`nvm use` reads `.nvmrc`), pnpm, and a Neon Postgres database.

```sh
git clone https://github.com/juandiegocastrillon/steward && cd steward
nvm use && pnpm install
# Fill in DATABASE_URL and DATABASE_URL_UNPOOLED (a Neon dev branch), COOKIE_SECRET, CRON_SECRET
cp .env.example .env.development.local
pnpm db:migrate && pnpm db:seed
pnpm dev                                 # http://localhost:3000
```

Checks: `pnpm test` (unit tests, including the scripts' schemas), `pnpm sim:check` (each planted trap gives its intended signal), `pnpm lint`.

Local work uses a separate Neon `dev` branch, never production. Production migrations run with `pnpm db:migrate:prod`, and pushes to `main` deploy to Vercel.

## Where things are

- [docs/specs/prototype-technical-spec.md](docs/specs/prototype-technical-spec.md): the technical spec, with the system diagram, data model, scripted agents, screens and routes.
- [docs/intent](docs/intent): the capability prediction and product proposal.
- [docs/plans](docs/plans): the step-by-step build plans.
