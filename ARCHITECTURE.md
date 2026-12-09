# Architecture

One Next.js app on Vercel and one Neon Postgres database. There is no queue, cache or separate backend: everything external to Steward (analytics, feature flags, support tickets) is simulated in Postgres, so the world is fake and deterministic while the product logic around it is real. The full design is in the [technical spec](docs/specs/prototype-technical-spec.md).

```mermaid
flowchart LR
  B[Browser] --> PX
  subgraph V[Vercel: one Next.js app]
    PX[proxy.ts<br/>GitHub session, access cookie] --> P[Pages, server components<br/>Home, Review, Setup]
    S[Simulator routes<br/>advance, inject, skip 90, reset]
    A[Agent routes<br/>guard, then Monitor / Review]
  end
  PX --> NA[Neon Auth<br/>GitHub OAuth]
  P --> DB[(Neon Postgres<br/>world, ground truth, audit, spend ledger)]
  S --> DB
  A --> DB
  A --> API[Anthropic API]
```

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind, Recharts |
| Data | Neon Postgres with Drizzle ORM; migrations in `drizzle/` |
| Identity | GitHub sign-in through Neon Auth |
| Hosting | Vercel; `main` auto-deploys; a daily cron deletes idle worlds |
| Tooling | pnpm, Node 24, Vitest |

## Code map

| Path | Holds |
| --- | --- |
| `app/(app)/` | Screens: Home (`/`), Review (`/experiments/[id]`), Setup (`/experiments/[id]/settings`) |
| `app/api/` | Route handlers: `sim/*`, `agents/*`, `experiments/[id]`, `access`, `admin/agents`, `auth`, `cron/cleanup` |
| `lib/sim/` | The simulator: scenario, seeded PRNG, daily data generation, events, clock, stats (z-test, CIs) |
| `lib/db/` | Drizzle schema, queries, deterministic seed |
| `lib/agents/` | Model and price config, the run meter, budgets and rate limits, the guard |
| `lib/access.ts`, `proxy.ts` | Access and admin codes, signed cookies, sign-in redirect |
| `scripts/` | `seed`, `sim-check` (traps give their intended signal), `guard-check` |

## The simulated world

Each signed-in visitor gets one world (`world_id`), seeded on first visit and rebuilt by Reset. The seed is a deterministic function with a fixed random seed, so every world starts the same and each planted trap always has the same right answer.

- **Metrics** are daily Bernoulli draws from a base rate plus the experiment's hidden true effect, with weekday seasonality, split by workspace size (solo, 2 to 9 seats, 10+). Significance tests on them behave like tests on real data.
- **Ground truth** (true effect, 90-day outcome, correct call) sits in its own table that pages and agents never read until Skip 90 days scores the Audit.
- **Simulator controls** (Advance a day, Inject event, Skip 90 days, Reset) are plain route handlers that write to the world. None of them calls Claude.

## Agents

Two agents, each a short tool-use loop on the Claude API run inside one route handler:

- **Monitor** (Claude Haiku 5.5) reads the latest data and raises alerts.
- **Review** (Claude Sonnet 5.5) submits one structured recommendation: decision, confidence, rationale, evidence, risks, and what would change its mind.

Their tools are connector-shaped reads (shaped like Amplitude, an analytics export and Zendesk) scoped to the visitor's world and to dates up to today's simulated date, so they can't see the future or the ground truth. Statistics are computed in code; Claude judges, it doesn't do arithmetic. The model never writes to a flag: after a recommendation, server code checks the experiment's Ask/Auto mode, permissions and confidence threshold, then either acts on the simulated flag or leaves the call pending for the PM.

## Access and cost controls

Because each agent run costs real money, every agent route passes one guard first: sign-in, an access code held in a signed cookie (sent to reviewers as a `?code=` link), a database kill switch, a $40 monthly app budget, a $3 daily visitor budget, hourly rate limits, and a world lock. Each run reserves its worst-case cost in `spend_ledger` before calling the model and settles to the real cost after. Anyone signed in can use the simulator; only the agents are gated.

## Status and expected change

Steps 1 to 5 of the [build plan](docs/plans) are live: hosting, sign-in and access gate, seed and simulator, the three screens, and the cost guard. The agent routes run the guard but are still stubs, and Trust analytics is not built yet.

The plan is likely to change: the prototype may replace live agent calls with mocked agent responses, so it shows what Steward would do without calling the API. If that happens, the access code, budgets and run meter are no longer needed, and this document will be updated to match.
