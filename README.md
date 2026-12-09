# Claude Steward prototype

Claude Steward is a product concept for Anthropic: an agent that watches a team's product experiments and makes the launch, kill or extend call, with a confidence it can be held to. This repo is the working prototype that goes with the take-home's capability prediction and product proposal.

**Live:** https://steward-ruddy-eight.vercel.app (sign in with GitHub)

**Status:** the simulator and the Home, Review and Setup screens are live. The agents and Trust analytics are still being built, and the agents may become scripted responses rather than live API calls (see [ARCHITECTURE.md](ARCHITECTURE.md#status-and-expected-change)).

## What it demonstrates

The proposal argues that the hard part of running experiments is not computing a p-value but judging what the numbers mean, and that a team will only hand that judgment to Claude once it can see Claude's track record. The prototype makes that concrete:

- **A simulated company.** "Fieldnote", a fictional B2B note-taking SaaS, runs six A/B tests. Each one hides a known true effect and a planted trap: a novelty effect, a segment-only win, a guardrail breach that shows only in support tickets, a latency regression, and a lucky streak that crosses p < 0.05 early.
- **Claude's calls.** A Monitor agent flags anomalies as days pass, and a Review agent recommends launch, launch to one segment, kill or extend, with confidence, evidence and what would change its mind.
- **Ask or Auto, per experiment.** In Ask mode the PM agrees or overrides. In Auto mode Steward acts on the (simulated) feature flag itself, but only inside the permissions and confidence threshold set for that experiment. Permissions are enforced in code, not in the prompt.
- **An Audit and trust analytics.** Skip 90 days reveals what really happened, scores every call Claude made, and compares Claude with the naive "ship if p < 0.05 on decision day" rule on the same data.

The world is fake on purpose: because the right answers are known, the Audit score means something.

## Suggested 5-minute tour

1. Sign in with GitHub. You get your own world, opening on day 4 of the experiments.
2. On **Home**, use the Simulator bar (the dashed box at the top) to **Advance a day** a few times and watch the running experiments.
3. Open **Dark mode default** around day 5: it looks like a significant win. Open **New pricing page** after day 9 and check the tickets guardrail.
4. Open **AI summary button** and look at the segment table: flat overall, but not for every workspace size.
5. Advance to day 14 (decision day), review each experiment, then **Skip 90 days** to see what happened.
6. **Reset** puts your world back to the start. Nobody else sees your world.

## Run it locally

Needs Node 24 (`nvm use` reads `.nvmrc`), pnpm, and a Neon Postgres database.

```sh
git clone https://github.com/juandiegocastrillon/steward && cd steward
nvm use && pnpm install
cp .env.example .env.local          # fill in the values it lists
# Put a Neon dev branch's DATABASE_URL and DATABASE_URL_UNPOOLED in .env.development.local
pnpm db:migrate && pnpm db:seed
pnpm dev                            # http://localhost:3000
```

Checks: `pnpm test` (unit tests), `pnpm sim:check` (each planted trap gives its intended signal), `pnpm lint`.

Local work uses a separate Neon `dev` branch, never production. Production migrations run with `pnpm db:migrate:prod`, and pushes to `main` deploy to Vercel.

## Where things are

- [ARCHITECTURE.md](ARCHITECTURE.md): how the prototype is built.
- [docs/intent](docs/intent): the capability prediction and product proposal.
- [docs/specs](docs/specs/prototype-technical-spec.md): the full technical spec.
- [docs/plans](docs/plans): the step-by-step build plans.
