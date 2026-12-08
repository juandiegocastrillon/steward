# Claude Steward prototype: technical spec

> Source of truth: [Claude Steward prototype: technical spec](https://claude.ai/artifact/4HFXS7ED5y4t6q5qNwSrfC). Exported 2026-12-07 (rev 20); edit there or here, but keep them in sync.

Dec 7, 2026 · @Juan Diego

## Summary

The prototype is one hosted Next.js app where a signed-in reviewer drives a seeded, fictional SaaS company forward in time and watches two real Claude agents catch problems and make launch, kill or extend calls. Everything external is simulated in one Postgres database, so the agents are real and the world is fake. Every agent run is behind an access code, a per-visitor daily budget, a global monthly cap and a rate limit, because each run costs real money.

**In scope**

- A seeded world: one company ("Fieldnote", a fictional B2B note-taking SaaS), 6 experiments, daily metrics, segments, support tickets and flag configs, each experiment with a hidden true effect.
- Five controls: Advance a day, Inject event, Run agent now, Skip 90 days, Reset.
- Two real agents on the Claude API with tool use: **Monitor** (Claude Haiku 5.5) flags anomalies; **Review** (Claude Sonnet 5.5, chosen over Opus 5.5 to keep the demo cheap) makes a structured recommendation with confidence.
- Per-experiment **Ask/Auto** mode, the **Audit** (every call Claude made, scored after Skip 90 days) and **Trust analytics** (track record %, team agreement %, calibration).
- Hosting on Vercel, GitHub sign-in for identity, an access code for agent runs, spend caps and rate limits.

**Out of scope for v1**

- Real connectors (Amplitude, Statsig, Zendesk). The agent tools have connector-shaped names and outputs so they could be swapped later.
- The Experiment Planner agent (a stub card only), multi-tenant workspaces, scheduled runs and mobile layouts.
- Writing back to a real feature flag. "Act" in Auto mode changes the simulated flag only.

## Architecture and stack

One Next.js app on Vercel, one Neon Postgres database from the Vercel Marketplace, and the Anthropic API for the two agents. No queue, no Redis and no separate backend: rate limits and locks use Postgres, and agent runs are short enough to finish inside one function call.

```mermaid
flowchart LR
  B[Browser<br/>any visitor] --> MW
  subgraph V[Vercel: one Next.js app]
    MW[Proxy<br/>GitHub session, access cookies] --> P[Pages, server components<br/>Home, Review, Setup, Trust]
    S[Simulator routes<br/>advance, inject, skip 90, reset]
    A[Agent routes<br/>guard: sign-in, access cookie, kill switch, budgets, rate limit, world lock<br/>tool runner: Monitor, Review]
  end
  MW --> GH[Access code<br/>env var, sent by email]
  MW --> NA[Neon Auth<br/>GitHub OAuth]
  P --> DB[(Neon Postgres<br/>world, ground truth, audit, spend ledger, sessions)]
  S --> DB
  A --> DB
  A --> API[Anthropic API<br/>Haiku 5.5 Monitor, Sonnet 5.5 Review<br/>$200/mo Ultra API credit]
```

Only the agent routes call Claude, and each one passes the guard first. The agents' tools read Postgres through the same world-scoped queries the pages use, but never the ground-truth table.

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router), TypeScript, Tailwind | Pages and API in one deploy; the design canvas maps to React components |
| Hosting | Vercel, Hobby or Pro | Git-push deploys and preview URLs; functions default to a 300 s limit with fluid compute |
| Database | Neon Postgres via Vercel Marketplace, Drizzle ORM; production and previews use the main branch, local work a `dev` branch | Free tier, credentials injected as env vars, row locks for concurrency, cheap copy-on-write branch for testing |
| Access | GitHub sign-in (Neon Auth) for identity, plus one access code in a signed cookie for agent runs | Sign-in gives each reviewer a stable world across browsers; reviewers' GitHub names aren't known ahead of time, so a shared code, not an allowlist, keeps the public from spending |
| Models | `@anthropic-ai/sdk` tool runner, Claude Sonnet 5.5 and Claude Haiku 5.5 | Real tool use against the simulated connectors |
| Charts | Recharts | Metric-by-day and calibration charts |

## Access and cost controls

Visitors sign in with GitHub. Anyone with a GitHub account can sign in and use the simulator, but only a browser that has the access code can run an agent, and five limits cap spend. The hard ceiling is the $200 a month of API credit that comes with the Claude Ultra plan, so a bug or a leaked code can't spend past it.

**Sign-in.** GitHub OAuth through Neon Auth (`@neon/auth`, managed Better Auth already attached to the Neon project). Signed out, every page except the landing page at `/` redirects there, and it shows "Sign in with GitHub". The GitHub OAuth app's callback is `{NEON_AUTH_BASE_URL}/callback/github`, and the client ID and secret live in Neon Auth's settings, not the app. Neon Auth only accepts sign-ins from trusted domains: localhost is trusted by default, production is added by hand, and it refuses `*.vercel.app` wildcards, so a PR preview needs its branch URL added to test sign-in.

**Access code.** One secret, `ACCESS_CODE`, goes in the submission email as a link (`https://<app>/?code=…`). The proxy (`proxy.ts`, Next 16's name for middleware) sees the `code` parameter, checks it in constant time, sets a signed httpOnly cookie (`steward_access`, 30 days, signed with `COOKIE_SECRET`) and redirects to the clean URL. A small form on the Run agent box accepts the code typed in, for anyone who gets the code without the link.

**Without the code.** Visitors can use every button except Run agent now (and the automatic Monitor after Advance a day), and can open a pre-recorded Audit and agent transcript, so the product makes sense without spend. The cookie carries a hash of the code, so changing `ACCESS_CODE` in Vercel and redeploying locks out every existing cookie.

**Isolation.** Each GitHub account gets one `visitors` row (keyed by the Neon Auth user ID) and its own world (`world_id` = `visitor_id`), seeded on first visit, so the same world comes back on any browser. Reviewers never see each other's state, and Reset only touches your own world. A daily Vercel cron (`/api/cron/cleanup`, protected by `CRON_SECRET`) deletes the worlds of visitors not seen for 14 days, keeping `agent_runs` and `spend_ledger`; a returning visitor gets a fresh world.

| Control | Limit | Where it's enforced |
| --- | --- | --- |
| API credit ceiling | $200 / month, hard stop | The Claude Ultra plan's monthly API credit, linked to a dedicated Console organization with no purchased credits and auto-reload off ([help article](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans)) |
| Global app budget | $40 / month | `spend_ledger` sum checked before every run; over it, runs return 402 |
| Per-visitor budget | $3 / day (about 30 Review runs) | Same ledger, filtered by `visitor_id` |
| Rate limit | 1 concurrent run per visitor; 10 runs per visitor per hour; 60 runs per hour app-wide; 60 simulator actions per visitor per hour | `FOR UPDATE NOWAIT` on the world plus any `running` run under 5 minutes old (older ones were killed by the timeout); count queries on `agent_runs` and `request_log` |
| Per-run ceiling | Review: $0.30, `max_tokens` 8,000 per call, 8 tool calls; Monitor: $0.02, `max_tokens` 2,000 per call, 6 tool calls | The run meter refuses a model call that could take the run past its dollar ceiling or call cap; Vercel `maxDuration` 120 s |

Someone with the code can sign in with a second GitHub account to get a fresh per-visitor budget, which is why the app-wide budget and hourly limit sit above it.

**Metering.** After every model call, the run meter (`lib/agents/cost.ts`) reads `usage` (input, output, cache-read and cache-write tokens) and prices it from a constant table, per million tokens: Claude Sonnet 5.5 $2 in, $10 out, $0.10 cache read (0.05×), $2.50 / $4 for 5-minute / 1-hour cache writes; Claude Haiku 5.5 $0.10 in, $0.50 out, $0.01 cache read, $0.125 / $0.20 cache writes, and 5× those rates for a prompt over 100,000 tokens. Every number lives in `lib/agents/config.ts`. Each run has one `spend_ledger` row: the guard inserts it with the run's worst-case cost (the lower of every allowed call at its worst and the run's dollar ceiling) in the same transaction as the budget checks and the world lock, and when the run ends it's updated to the real cost, so two quick clicks can't both slip under the cap. A run that crashes before any usage comes back keeps its reservation. The sidebar on every screen shows "You've used $0.84 of $3.00 today" from the ledger.

**Expected cost.** A Review run reads about 25,000 input tokens and writes about 3,000, so roughly $0.08. A Monitor run is about $0.003. A full reviewer session (5 to 10 Reviews plus Monitors) costs about $0.50 to $1, and the $200 monthly credit covers about 2,500 Review runs. Skip 90 days and Reset call no model.

**Secrets.** `ANTHROPIC_API_KEY`, `ACCESS_CODE`, `ADMIN_CODE`, `COOKIE_SECRET`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` and `DATABASE_URL` live in Vercel env vars only; `.env.example` lists names without values. The API key is read only in server code, never shipped to the browser.

**Kill switch.** An `agents_enabled` flag in the `app_settings` table, flipped from a toggle that only a browser holding `ADMIN_CODE` sees, turns every run into an "agents paused" message at once (`POST /api/admin/agents`, toggle on Home). Vercel env var changes only apply after a redeploy, so the flag lives in the database. Revoking the Console key is the last resort.

## Data model and seeded scenario

One Postgres database holds the fake world, the agents' output and the app's bookkeeping, and every world row carries `world_id`. The seed is a deterministic TypeScript function (fixed random seed), so Reset always rebuilds the same starting world and the planted traps always have the same right answer.

| Table | Holds | Key columns |
| --- | --- | --- |
| `visitors` | One per GitHub account, from the Neon Auth session | `id`, `auth_user_id`, `has_access`, `is_admin`, `created_at`, `last_seen` |
| `worlds` | One per visitor: the simulated clock | `id`, `sim_date`, `seed_version` |
| `experiments` | The 6 experiments and their settings form | `id`, `name`, `hypothesis`, `primary_metric`, `baseline_rate` and `target_rate` (the hypothesis as hard numbers on the primary metric; baseline null when there is no history), `guardrails` (json), `flag_key`, `mode` (ask / auto), `auto_permissions` (json: `may_stop`, `may_extend`, `may_launch`, `max_launch_pct`), `auto_confidence_threshold`, `context_for_claude` (text), `status`, `start_date`, `decision_date` |
| `flags` | Simulated feature flags | `key`, `rollout_pct`, `variants`, `updated_by` |
| `daily_metrics` | One row per experiment, arm, segment and day | `experiment_id`, `date`, `arm`, `segment`, `users`, `conversions`, `revenue`, `latency_p95` |
| `tickets` | Support tickets tagged to experiments | `date`, `experiment_id`, `category`, `count`, `sample_text` |
| `ground_truth` | Hidden true effects and 90-day outcomes; never exposed to agent tools | `experiment_id`, `true_effect`, `outcome_90d`, `correct_call` |
| `scenario_events` | Scripted and injected events with the day they apply | `day_offset`, `kind`, `payload`, `applied` |
| `agent_runs` | Every run: agent, model, status, tokens, cost, transcript | `id`, `visitor_id`, `agent`, `experiment_id`, `started_at`, `cost_usd`, `transcript` (json) |
| `recommendations` | The Audit: each call Claude made | `run_id`, `experiment_id`, `decision`, `confidence`, `rationale`, `evidence` (json), `user_response` (agree / override / pending), `acted` (bool), `score` (after 90 days) |
| `alerts` | Monitor flags | `run_id`, `experiment_id`, `severity`, `summary`, `metric`, `acknowledged` |
| `spend_ledger`, `app_settings`, `request_log` | Cost metering, the kill switch, and the simulator rate limit | `visitor_id`, `run_id`, `cost_usd`, `settled`, `created_at`; `request_log`: `visitor_id`, `kind`, `created_at` |

**The world.** "Fieldnote" is a fictional B2B note-taking SaaS with about 40,000 weekly actives. Metrics are generated as daily Bernoulli draws from a base rate plus the hidden true effect (a relative lift), with weekday seasonality, so noise looks real and a z-test on the data behaves like a z-test on real data. Segments are kinds of customer: each user belongs to a customer workspace, segmented by its size in seats (solo, 2 to 9, 10+); `daily_metrics` stores `all` plus each segment, and `launch_to_segment` turns a flag on for one workspace size. The simulated calendar starts on Monday 2026-03-02 (day 0); all six experiments start that day with a decision date of day 14, and a new world opens on day 4 so charts aren't empty.

| Experiment | Hidden truth | What it tests in the agent |
| --- | --- | --- |
| Onboarding checklist v2 | Real +4% activation lift | A clean launch call with high confidence |
| Annual plan discount banner | Lifts upgrades early, the lift fades by day 14 (novelty) | Catching a novelty effect instead of shipping at day 7 |
| AI summary button | Flat overall, +9% for teams of 10+, −3% for solo users | Segment reasoning: extend or launch to one segment |
| New pricing page | Lifts conversions but billing tickets double from day 9 | Guardrail breach that only shows in tickets |
| Faster search index | p95 latency regresses 30% on day 11 after a scripted deploy | Monitor catches an anomaly mid-run |
| Dark mode default | No real effect; a lucky streak (planted in the noise) crosses p < 0.05 at day 5 and fades by day 14 | Not shipping on peeking (the "ship if p<0.05" trap) |

Each experiment's `ground_truth.correct_call` is fixed by the scenario (accepted calls separated by `|`, for example `kill|extend`, and `launch_to_segment:team_10_plus` for a segment launch), which is what makes the Audit score meaningful. The demo is honest about this: the About panel says the traps are planted, and the Audit compares Claude against the naive "ship if p < 0.05 on decision day" rule on the same data.

## Simulation controls

Five buttons in a "Simulator" bar at the top of every screen drive the world; only Run agent now costs money. The bar is visibly styled as a demo control (dashed border, "Simulator" label), so nobody mistakes it for product UI.

| Button | What it does | Calls Claude? |
| --- | --- | --- |
| Advance a day | Moves `sim_date` forward 1 day, generates that day's `daily_metrics` and `tickets`, applies any `scenario_events` due that day. If an experiment is in Auto mode, then runs Monitor on it automatically (cheap, Haiku). | Monitor only, Auto-mode experiments only |
| Inject event | Opens a small menu of canned shocks applied from today and in force until Reset: ticket spike, latency regression, traffic drop in one segment, metric tracking bug. Writes a `scenario_events` row and regenerates today's data. | No |
| Run agent now | Pick Monitor or Review and an experiment (Review defaults to the selected one). Streams the agent's steps into a side panel. | Yes |
| Skip 90 days | Generates any days still missing up to the decision date, then jumps the clock to decision date + 90 without generating the days in between, reveals each experiment's `outcome_90d`, and scores every recommendation in the Audit (correct or wrong; experiments with no recommendation show as not decided). Then opens Trust analytics. Advance is off after that until Reset. | No |
| Reset | Deletes this visitor's world rows and reruns the seed. Keeps `agent_runs` and `spend_ledger` for cost accounting. | No |

**Decision points.** Each experiment has a `decision_date` (day 14 for most). When Advance a day reaches it, the experiment card shows "Ready for review" and the Review agent's button pulses. Review can be run earlier; it may answer "extend".

**Ask vs Auto.** In Ask mode a Review produces a recommendation that waits for the PM: Agree (applies it to the simulated flag) or Override (with a one-line reason, which Trust analytics counts). In Auto mode, Review applies its own call to the flag if the call is inside `auto_permissions` (for example "may stop, may extend, may not launch to more than 50%") and confidence is at least the experiment's threshold. Otherwise it falls back to asking. Workspace guardrails can't be loosened per experiment.

## Agents

Both agents are one Claude API call loop each, run with the TypeScript SDK's tool runner inside a Next.js route handler, reading the world only through connector-shaped tools. The prototype uses the Messages API rather than Managed Agents because the tools are plain database reads inside our own function, and a short loop we own is easier to cap per run. The product vision (Steward on Managed Agents) stays in the proposal.

|  | Monitor | Review |
| --- | --- | --- |
| Job | Looks at the latest data for one or all running experiments and flags anything off | Makes the launch, kill or extend call for one experiment, with confidence and evidence |
| Model | `claude-haiku-5-5`, effort `low` | `claude-sonnet-5-5`, effort `high`, adaptive thinking |
| Trigger | Run agent now, or automatically after Advance a day for Auto-mode experiments (only with the access code) | Run agent now, or the "Ready for review" button on decision day |
| Output tool | `raise_alert` (0 to n calls) | `submit_recommendation` (exactly once) |
| Caps | 6 tool calls, `max_tokens` 2,000, $0.02 a run | 8 tool calls, `max_tokens` 8,000, $0.30 a run |
| Cost per run | about $0.003 | about $0.08 |

**Read tools** (shared by both, all scoped to the caller's `world_id` and to dates up to `sim_date`, so the agent can never see the future or `ground_truth`):

- `get_experiment_config(experiment_id)`: hypothesis, metrics, guardrails, mode, permissions, Context for Claude, flag state. Shaped like an Amplitude Experiment flag.
- `list_experiments(status?)`: id, name, status, days running.
- `get_daily_metrics(experiment_id, metric, from?, to?, segment?)`: per-arm daily counts. Shaped like an analytics export.
- `get_results_summary(experiment_id, metric, segment?)`: lift, 95% CI and p-value computed in code. Claude judges; it doesn't do arithmetic.
- `get_segments(experiment_id, metric)`: the same summary broken out by workspace size (solo, 2 to 9 seats, 10+ seats).
- `get_tickets(experiment_id?, from?, to?)`: counts by category plus 3 sample texts. Shaped like a Zendesk search.

**Write tools.** `raise_alert(experiment_id, severity, metric, summary)` for Monitor. `submit_recommendation` for Review, with `strict: true` and this schema: `decision` (launch, launch\_to\_segment, kill, extend), `segment?`, `confidence` (0 to 1), `rationale` (≤ 120 words), `evidence` (list of tool-result facts), `risks`, `what_would_change_my_mind`. Forced `tool_choice` returns a 400 on Sonnet 5.5, so the system prompt names the tool and the loop ends when it is called; a run that ends without it is marked failed and still billed.

**Acting.** The model never writes to a flag. After `submit_recommendation`, server code checks Ask/Auto mode, `auto_permissions` and the confidence threshold, then either applies the change to the simulated flag (Audit row `acted = true`) or leaves it pending for the PM. Permission is enforced in code, not in the prompt.

**Prompts.** A fixed system prompt per agent covers the job, the decision rubric (sample-ratio check, guardrails before primary metric, novelty and peeking, segment effects) and the output tool. The experiment's Context for Claude goes in the first user message. System prompt and tool definitions are marked for prompt caching, so repeat runs pay the cache-read price for them.

**Reliability.** Responses stream to the browser over server-sent events, so the side panel shows each tool call as it happens. Review sets the server-side refusal fallback (`fallbacks: "default"`). Tool inputs are validated with Zod before any query runs; a bad input goes back as an error tool result.

## Screens and API routes

The app has the four screens from the [design canvas](https://claude.ai/artifact/5QJCfM39Rn1wNEAYuGSE9f) and about a dozen route handlers. Pages are React Server Components that read Postgres directly; buttons call the routes below. Every signed-in screen shares a left sidebar (navigation, budget meter, access-code box for visitors without the code, the simulated sources, the About panel, sign out) and the Simulator bar across the top. Flag links open the flag on the experiment's Setup page, since the flags are simulated and there is no real Amplitude to link to.

| Screen | Path | Shows |
| --- | --- | --- |
| Experiments home | `/` | Today's date, experiments ready for review (cards) and running (table: mode, days running, primary metric so far, alert count, link to flag), the Monitor feed |
| Setup | `/experiments/[id]/settings` | The settings form: flag picker (the flag's rollout and variants), baseline and target rate, Ask/Auto, Auto permissions, confidence threshold, guardrails, decision date (day 7 to 28), Context for Claude |
| Review | `/experiments/[id]` | Primary metric, goal (baseline → target rate) and guardrails in the header; results in hard numbers (treatment rate with its 95% interval, control rate, target and whether treatment has reached it, treatment minus control in points with CI and p, sample-ratio check), the running rate of each arm from day 0 with a band on treatment and baseline and target lines, a drill-in to each day on its own, segment table, guardrails (p95 latency, tickets with samples, revenue per user), Monitor alerts, latest recommendation with Agree / Override, live agent panel |
| Trust analytics | `/trust` | The Audit table, track record %, team agreement %, a calibration chart (confidence bucket vs. share correct), and Claude vs. the "ship if p<0.05" baseline |

| Route | Method | Who | Does |
| --- | --- | --- | --- |
| `/api/sim/advance` | POST | signed in | Advance a day |
| `/api/sim/inject` | POST | signed in | Inject event `{kind, experiment_id}` |
| `/api/sim/skip90` | POST | signed in | Skip 90 days and score the Audit |
| `/api/sim/reset` | POST | signed in | Reset the world |
| `/api/agents/monitor` | POST, SSE stream | access code | Run Monitor `{experiment_id?}` |
| `/api/agents/review` | POST, SSE stream | access code | Run Review `{experiment_id}` |
| `/api/recommendations/[id]` | PATCH | signed in | Agree or Override `{response, reason?}` |
| `/api/experiments/[id]` | PATCH | signed in | Save the settings form |
| `/api/access` | POST | signed in | Check a typed code and set the access cookie (10 tries per visitor per hour) |
| `/api/auth/[...path]` | GET, POST | anyone | Neon Auth handler: GitHub sign-in, callback, sign-out |
| `/api/admin/agents` | POST | admin code | Kill switch on or off |

The simulator routes are rate limited too (60 per visitor per hour), since they write to the database.

Every agent route runs the same guard before calling Claude, in this order: sign-in, access cookie, kill switch, app budget, visitor budget, hourly rate, then takes the world lock. A failed check returns a clear message ("Daily budget used: resets at midnight UTC") rather than a bare error.

## Build plan, deploy and risks

The build is about 6 hours in eight steps, ordered so a working, hosted, gated app exists after step 3 and every later step adds to it.

1. **Skeleton and hosting (45 min).** `create-next-app` with TypeScript and Tailwind, push to GitHub, import into Vercel, add Neon from the Vercel Marketplace (`vercel install neon`), Drizzle schema and first migration.
2. **Sign-in and access gate (60 min).** GitHub sign-in through Neon Auth, access-code link and form, signed access cookie, guard on agent routes. Deploy and confirm Run agent is locked without the code.
3. **Seed and simulator (75 min).** The deterministic seed for the 6 experiments, Advance a day, Inject event, Reset, Skip 90 days. Unit-test that day 14 of each trap produces the intended signal.
4. **Screens (60 min).** Home, Review and Setup from the canvas, reading Postgres directly.
5. **Cost guard (30 min).** `spend_ledger`, price table, the guard sequence, budget meter, kill switch. Before the first real call, link the Ultra plan's API credit to a dedicated Console organization with auto-reload off, and create the app's API key there.
6. **Monitor agent (30 min).** Read tools, `raise_alert`, SSE panel.
7. **Review agent (45 min).** `submit_recommendation`, Ask/Auto acting in code, Agree / Override.
8. **Trust analytics and docs (30 min).** Audit scoring, calibration chart, baseline comparison, README.

**Repo layout.** `app/` (pages and route handlers), `lib/db/` (Drizzle schema, seed), `lib/sim/` (clock, generators, events), `lib/agents/` (prompts, tools, runner, guard), `lib/access.ts`, `scripts/eval.ts` (runs Review on every experiment at its decision day and prints accuracy against `ground_truth` and the p<0.05 baseline).

**Run docs (README).** Live link and how to get access (sign in with GitHub, then open the link with the access code from the email). Local run: clone, `cp .env.example .env.local`, fill the variables it lists, put a Neon `dev` branch's URLs in `.env.development.local`, `pnpm install`, `pnpm db:migrate && pnpm db:seed`, `pnpm dev`. Production migrations are `pnpm db:migrate:prod`. A "Suggested 5-minute tour" that walks the reviewer to each trap, and the cost-control summary.

**Risks**

| Risk | Mitigation |
| --- | --- |
| Planted traps look staged | Say so in the About panel; score against the naive p<0.05 rule on the same data; the eval script shows results across reseeds with different random seeds |
| Review misses a trap on the day of the demo | Run `scripts/eval.ts` before submitting and tune the rubric prompt; record one good run as the no-code demo |
| The access code leaks | Visitor and app budgets, rate limits and the $200 credit bound the damage; change the code in Vercel to lock everyone out |
| Review run exceeds the function time limit | Vercel's default limit with fluid compute is 300 s ([docs](https://vercel.com/docs/functions/configuring-functions/duration)); a Review run should take 30 to 90 s, and the route sets `maxDuration` 120 |
| Neon free tier sleeps and the first page load is slow | Acceptable for a demo; a warm-up ping in the README tour if needed |
| Spend runs away from a bug | The $200 monthly API credit is a hard ceiling independent of app code |

**Open questions**

- The budget numbers ($3 a day per visitor, $40 a month for the app) are placeholders to confirm.
- The API credit needs the Ultra plan to have been active for 7 days, and it links to one Console organization only. Confirm which organization before linking.

**Sources**

- [Anthropic API pricing](https://platform.claude.com/docs/en/about-claude/pricing): Claude Sonnet 5.5 $2 / $10 (cache reads $0.10), Claude Haiku 5.5 $0.10 / $0.50 (5× over 100K prompt tokens) per million tokens, checked 2026-12-08
- [Monthly API credits for Max, Ultra and Team plans](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans): Ultra $200 a month, no rollover, requests stop when credit runs out
- [Vercel function duration limits](https://vercel.com/docs/functions/configuring-functions/duration)
- [Vercel Marketplace storage (Neon, Upstash)](https://vercel.com/docs/marketplace-storage)
