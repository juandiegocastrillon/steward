# Claude Product Experiment prototype: technical spec

> Updated 2026-12-09 in the repo for scripted agents. This file is the source of truth; the earlier Claude Doc export (rev 20) is out of date.

Dec 9, 2026 · @Juan Diego

## Summary

The prototype is one hosted Next.js app where a reviewer drives a seeded, fictional SaaS company forward in time and watches Claude catch problems, predict each experiment's 90-day outcome and make the launch, extend, tweak, kill or ask call. Everything is simulated in one Postgres database, **including the agents**: Monitor alerts and decision-agent recommendations are hand-written scripts keyed to the experiment and the simulated day. No Claude API call is made, so there is no access code, budget or sign-in. The prototype shows the product's shape (Ask and Auto modes, the Audit, Trust analytics, the backtest) rather than live model quality; the app says so.

**In scope**

- A seeded world: one company ("Fieldnote", a fictional B2B note-taking SaaS), 6 experiments, daily metrics, segments, support tickets and flag configs, each experiment with a hidden true effect.
- Simulator controls: Advance a day, Inject event, Ask Claude now, Skip 90 days, Reset.
- Two **scripted agents**: **Monitor** posts alerts with evidence on the days its script says; the **decision agent** posts a recommendation that predicts the 90-day goal rate first, then recommends, with three layers of checks, confidence and what would change its mind. A side panel replays each run's scripted steps.
- Per-experiment **Ask/Auto** mode with **who to ask**, plus seeded **workspace rules** that an experiment can tighten but never loosen. Permission checks run in code.
- The **Audit** (every call, scored against the measured outcome at 30 and 90 days, overrides recorded with a reason), **Trust analytics**, which answers a PM's question "can I let Claude act on its own here?": Claude's track record by kind of experiment with a suggestion for each (Auto, keep Ask, a rule keeps Ask, too few to tell), the bad ideas it stopped and the ones it missed, and overrides with who turned out right. It draws on a seeded **backtest** of past experiments with known outcomes.
- Hosting on Vercel with an anonymous visitor cookie, one world per visitor.

**Out of scope**

- Real agents and the Claude API, and with them the cost guard, access code, kill switch and GitHub sign-in (all built in steps 2 and 5, removed in step 6).
- Real connectors (Amplitude, Statsig, Zendesk), writing to a real flag, the Experiment Planner, a team-wide stop switch, connecting or disconnecting sources, multi-tenant workspaces and mobile layouts.

## Architecture and stack

One Next.js app on Vercel and one Neon Postgres database. No external API, queue or auth provider.

```mermaid
flowchart LR
  B[Browser<br/>any visitor] --> MW
  subgraph V[Vercel: one Next.js app]
    MW[Proxy<br/>sets the visitor cookie] --> P[Pages, server components<br/>Home, Decision, Setup, Trust]
    S[Simulator routes<br/>advance, inject, skip 90, reset]
    A[Agent routes<br/>monitor, decision: look up script, act in code]
    M[lib/mock<br/>scripted alerts, decisions, steps, backtest]
  end
  P --> DB[(Neon Postgres<br/>world, ground truth, audit)]
  S --> DB
  A --> M
  A --> DB
  S --> A
```

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | Next.js (App Router), TypeScript, Tailwind | Pages and API in one deploy; the design canvas maps to React components |
| Hosting | Vercel | Git-push deploys and preview URLs |
| Database | Neon Postgres via Vercel Marketplace, Drizzle ORM; production and previews use the main branch, local work a `dev` branch | Free tier, row locks, a cheap branch for testing |
| Identity | Anonymous `steward_visitor` cookie (signed with `COOKIE_SECRET`, 1 year) | No spend to protect, so no sign-in in a reviewer's way; each browser gets its own world |
| Agents | Scripts in `lib/mock/`, typed with Zod | Shows the product without API cost or model variance |
| Charts | Recharts | Metric-by-day charts |

**Visitors.** The proxy (`proxy.ts`) sets `steward_visitor` (a random UUID plus an HMAC) on the first request without a valid one. `visitors` has one row per cookie, and its world (`world_id = visitor_id`) is seeded on first visit. Reset only touches your own world. The daily cron (`/api/cron/cleanup`, `CRON_SECRET`) deletes visitors not seen for 14 days, with their worlds. Simulator routes keep the 60-per-visitor-per-hour limit (`request_log`), since anyone can write to the database.

**Secrets.** `DATABASE_URL`, `COOKIE_SECRET` and `CRON_SECRET` in Vercel env vars; `.env.example` lists the names.

## Data model and seeded scenario

The seed is a deterministic TypeScript function (fixed random seed), so Reset rebuilds the same world and the traps always have the same right answer.

| Table | Holds | Key columns |
| --- | --- | --- |
| `visitors` | One per visitor cookie | `id`, `created_at`, `last_seen` |
| `worlds` | One per visitor: the simulated clock | `id`, `sim_date`, `seed_version` |
| `workspace_rules` | Seeded rules every experiment inherits | `world_id`, `id`, `text`, `kind` (`force_ask` / `forbid`), `applies_to` (json: experiment tags) |
| `experiments` | The 6 experiments and their settings | as before (`baseline_rate`, `target_rate`, `guardrails`, `flag_key`, `mode`, `auto_permissions`, `auto_confidence_threshold`, `context_for_claude`, `status`, dates), plus `who_to_ask` (text), `tags` (json, for example `["pricing"]`) |
| `flags` | Simulated feature flags | `key`, `rollout_pct`, `variants`, `updated_by` |
| `daily_metrics`, `tickets`, `scenario_events` | The simulated world | unchanged |
| `ground_truth` | Hidden effects and outcomes; never shown before Skip 90 days | `true_effect`, `outcome_30d`, `outcome_90d` (each with the measured primary rate for control and treatment), `correct_call` |
| `agent_runs` | Every scripted run and its replayed steps | `id`, `world_id`, `agent` (monitor / decision), `experiment_id`, `sim_day`, `steps` (json), `created_at` |
| `recommendations` | The Audit: each call Claude made | `run_id`, `experiment_id`, `sim_day`, `decision` (launch / launch_to_segment / extend / tweak / kill / ask), `segment?`, `tweak?`, `predicted_rate_90d`, `predicted_low`, `predicted_high`, `confidence`, `checks` (json: `rules`, `traps`, `outside`, each a list of `{name, status: pass/warn/fail, detail}`), `rationale`, `evidence`, `risks`, `what_would_change_my_mind`, `user_response` (agree / override / pending), `override_reason`, `responded_at`, `acted`, `measured_rate_30d`, `measured_rate_90d`, `score` (correct / wrong / not_scored) |
| `alerts` | Monitor flags | `run_id`, `experiment_id`, `severity`, `metric`, `summary`, `evidence` (json), `acknowledged` |
| `request_log` | The simulator rate limit | `visitor_id`, `kind`, `created_at` |

Removed in step 6: `spend_ledger`, `app_settings`, access attempts, and the token and cost columns of `agent_runs`.

**The world.** Unchanged from step 3: "Fieldnote", about 40,000 weekly actives, daily Bernoulli draws with weekday seasonality, segments by workspace size (solo, 2 to 9, 10+), calendar from Monday 2026-03-02 (day 0), decision date day 14, a new world opens on day 4.

| Experiment | Hidden truth | What it shows |
| --- | --- | --- |
| Onboarding checklist v2 | Real +4% activation lift | A clean launch with high confidence |
| Annual plan discount banner | Early lift that fades by day 14 (novelty) | Not shipping a novelty effect |
| AI summary button | Flat overall, +9% for 10+ seat workspaces, −3% for the rest | Launching to one segment |
| New pricing page | Lifts conversions but billing tickets jump from day 9 | A guardrail that only shows in tickets; the workspace rule forces Ask |
| Faster search index | p95 latency 30% worse from day 11 | Monitor catches a mid-test anomaly |
| Dark mode default | No effect; a lucky streak crosses p<0.05 on day 5 | Not shipping on peeking |

`correct_call` keeps its format (`kill|extend`, `launch_to_segment:team_10_plus`), and `tweak` is accepted where the scenario lists it.

## Scripted agents

Both agents are lookups, not model calls. `lib/mock/` holds the scripts as typed data, validated by Zod in a unit test:

- `monitor.ts`: for each experiment, a list of `{day, severity, metric, summary, evidence, steps}`. There is also one template per injectable event kind, filled in with the experiment and the day, so an injected shock produces an alert the next day.
- `decisions.ts`: for each experiment, a list of recommendations keyed by the first day they apply, each with every `recommendations` field above and its `steps`. The script used is the latest one whose day is at or before today. Before the decision date the scripts mostly say extend, for example dark mode on day 5 ("p<0.05 after 5 days of a 14-day test is peeking").
- `steps`: 4 to 7 short lines such as "Read flag pricing_page_v3: 50% treatment", "Recomputed results from raw daily rows" and "Billing tickets 2.6× the pre-test rate since day 9". The side panel shows them one at a time, about 400 ms apart, so a run reads like an agent working.
- `backtest.ts`: about 24 past Fieldnote experiments with known 90-day outcomes. Each has tags, the team's call, confidence and forecast, Claude's predicted rate, interval, call and confidence, and the measured 90-day rate.

**The scripts are honest.** Claude gets 5 of the 6 live experiments right. The miss is a low-confidence call, so the track record and the Audit have something real to show. On the backtest, Claude is right on 20 of 24 against the team's 16, strong on onboarding and search and weaker on pricing and UI, and it still ships 2 bad ideas and holds back 2 good ones. Every prediction is a hard number on the primary metric (for example "activation 30.0% → 31.1% at 90 days, 30.6% to 31.6%"), never a relative lift.

**Monitor** runs for every running experiment on Advance a day, and on demand from Ask Claude now. It writes a run and its alerts. An experiment with no scripted alert that day gets a run with "No issues" steps and no alert.

**Decision agent** runs from Ask Claude now or the "Ready for a decision" button. It writes a run and a `recommendations` row. In Auto mode it runs by itself on the decision date.

**Acting** (`lib/agents/act.ts`), in code. After a recommendation is written, it is applied to the simulated flag (`acted = true`, `updated_by = "Claude"`) only if all of these hold:

- the experiment is in Auto mode and no workspace rule forces Ask for its tags;
- the decision is within `auto_permissions` and the rollout limit;
- confidence is at least the threshold;
- the decision is not `ask`.

Otherwise it waits for `who_to_ask`. Agree applies it; Override records the reason and `responded_at`.

## Simulation controls

The Simulator bar sits across the top of every screen, styled as a demo control.

| Button | What it does |
| --- | --- |
| Advance a day | Moves `sim_date` forward 1 day, generates that day's metrics and tickets, applies due events, runs Monitor on every running experiment, and runs the decision agent on Auto-mode experiments that reach their decision date |
| Inject event | A canned shock (ticket spike, latency regression, segment traffic drop, tracking bug) from today until Reset; Monitor's matching template alerts on the next Advance |
| Ask Claude now | Monitor or the decision agent on one experiment, today |
| Skip 90 days | Generates days up to the decision date, then jumps to decision date + 90, reveals the 30- and 90-day outcomes, fills `measured_rate_30d` and `measured_rate_90d`, and scores every recommendation. Then opens Trust analytics |
| Reset | Deletes this visitor's world and reseeds it |

The measured outcome of a killed experiment comes from the simulation's truth. A real product would need a holdback to measure it, and Trust analytics says so in a caption.

## Screens and routes

Four screens from the [design canvas](https://claude.ai/artifact/5QJCfM39Rn1wNEAYuGSE9f), with "Experiment Review" renamed **Decision**. The sidebar has navigation, the simulated sources (read-only), the About panel ("Fieldnote and Claude's responses are simulated") and no budget or code box.

| Screen | Path | Shows |
| --- | --- | --- |
| Experiments home | `/` | Ready for a decision (cards with the latest prediction and call), running experiments, the Monitor feed |
| Setup | `/experiments/[id]/settings` | As in step 4, plus who to ask and the workspace rules that apply (a rule that forces Ask disables the Auto card with the reason), plus "Claude suggests Auto" when the backtest record for the experiment's tags is strong |
| Decision | `/experiments/[id]` | Results in hard numbers as in step 4, alerts, and the recommendation card: predicted 90-day rate against the target, the call, confidence, the three check layers, evidence, risks, what would change its mind, Agree / Override, and the step-replay panel |
| Trust analytics | `/trust` | Headline tiles (live and past calls that held up at 90 days, Claude right when it and the team disagreed, override rate against the proposal's 30% kill line and who was right on the overrides), the record by kind of experiment with a suggestion for each, the bad ideas stopped and shipped and the good ones held back, the Audit table (prediction, measured at 30 and 90 days, call, acted, response and reason, score), and the past experiments |

| Route | Method | Does |
| --- | --- | --- |
| `/api/sim/advance`, `inject`, `skip90`, `reset` | POST | Simulator |
| `/api/agents/monitor` | POST | Scripted Monitor run `{experiment_id?}`, returns the run with its steps |
| `/api/agents/decision` | POST | Scripted decision run `{experiment_id}`, then acting |
| `/api/recommendations/[id]` | PATCH | Agree or Override `{response, reason?}` |
| `/api/experiments/[id]` | PATCH | Save settings (rejects Auto when a rule forces Ask) |
| `/api/cron/cleanup` | GET | Delete idle visitors |

## Build plan

Steps 1 to 8 are done. Steps 6 to 8 replaced the old Monitor, Review and Trust plans. They can run in parallel, but must merge in order (6, then 7, then 8). Each one rebases on main and regenerates its own migration before merging, so the drizzle snapshots stay linear.

6. **Remove the guard and sign-in.** Anonymous cookie, drop the cost guard, access code, kill switch and Neon Auth.
7. **Scripted agents and the Decision screen.** `lib/mock` monitor and decision scripts, step replay, acting, Agree / Override, who to ask, workspace rules.
8. **Audit, Trust analytics and backtest.** 30- and 90-day scoring, `/trust`, the backtest data and panel, the Auto suggestion.
9. **Trust as a track record.** Replace the calibration chart and the p<0.05 comparison with Claude's record by kind of experiment, what it caught and missed, and overrides with who was right.

**Repo layout.** `app/` (pages and routes), `lib/db/` (schema, seed), `lib/sim/` (clock, generators, events, stats), `lib/mock/` (scripts), `lib/agents/` (run, act), `scripts/`.

**Risks**

| Risk | Mitigation |
| --- | --- |
| Scripted responses read as a fake product | The About panel and README say the agents are scripted, and why; the proposal's success metrics (backtest, live catches, Auto trust) are what the scripts illustrate |
| A reviewer injects an event the scripts didn't plan | One Monitor template per event kind; the decision script for that day stays the same and says so in `what_would_change_my_mind` |
| Planted traps look staged | Said in the About panel |
| Neon free tier sleeps | Acceptable for a demo |
