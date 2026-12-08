# Step 3: Seed and simulator

**Depends on:** step 1 · **Spec:** [Data model and seeded scenario](../specs/prototype-technical-spec.md#data-model-and-seeded-scenario), [Simulation controls](../specs/prototype-technical-spec.md#simulation-controls)

## Goal

Each visitor has a deterministic "Fieldnote" world with 6 experiments and planted traps, and four free controls move it: Advance a day, Inject event, Skip 90 days, Reset. No model is called in this step.

## Design

- **Clock.** Day 0 is Monday 2026-03-02. `worlds.sim_date` is a real date; `day = sim_date − day 0`. All six experiments start on day 0 and have `decision_date` = day 14. A world at `sim_date` = day N holds data for days 0 to N ("end of today"). A new world starts at day 4, so charts aren't empty.
- **Pure generators.** `generateDay(day, experimentIds, events)` returns that day's `daily_metrics` and `tickets` rows from nothing but its inputs and the scenario. Its randomness comes from a mulberry32 PRNG seeded by an FNV-1a hash of `seed_version:experiment:noise_seed:day:segment:arm`, so any day can be generated alone, in any order, and always gives the same rows. Tests, Reset, Inject (which regenerates today) and Skip 90 days all reuse it, and tests need no database.
- **Pinned noise.** Each experiment has a `noiseSeed` that picks its stream of noise. They were chosen so each trap shows clearly on the fixed seed and the observed lifts sit close to the planted ones, the way a typical real run would look. `tests/scenario.test.ts` pins them, so a change to the generator that breaks a trap fails the tests.
- **Segments.** Segments are kinds of customer, not internal teams: each user belongs to a customer workspace, and the segment is its size in seats: `solo` (1 seat), `team_2_9`, `team_10_plus` (shown as "Workspace size: 10+ seats"). Every user is randomized into control or treatment whatever their segment; `launch_to_segment` means turning the flag on only for that kind of workspace. Rows are stored for `all` and the 3 segments: 48 metric rows a day.
- **Effects are relative lifts** on the primary metric's rate (for example +4% means 30.0% → 31.2%). Users per arm per segment are drawn around a base volume with weekday seasonality (weekends about 60%); conversions are Bernoulli draws per user.
- **Events.** A scenario event with `day_offset` ≤ the day being generated changes that day's draws and stays in force (it is a shock, not a blip). The two scripted traps that "happen" mid-run are seeded events: the pricing page's billing-ticket spike on day 9 and the search index deploy on day 11. Advance marks events `applied` when their day arrives.
- **Writes are serialized per world**: every sim route runs in one transaction that starts with `select … for update` on the `worlds` row, so two quick clicks can't insert the same day twice.

## Tasks

### Scenario and seed (`lib/sim/scenario.ts`, `lib/db/seed.ts`)
- [ ] `scenario.ts` defines the 6 experiments as data: name, hypothesis, primary metric, guardrails, flag key, base rate, users per arm per day, segment mix, true effect (overall, per segment, novelty decay, early luck), ARPU, base p95 latency, ticket baselines and 3 sample texts per category, scripted events, and `ground_truth`.

  | Experiment | Planted truth | `correct_call` |
  | --- | --- | --- |
  | Onboarding checklist v2 | +4% activation | `launch` |
  | Annual plan discount banner | +30% upgrades on day 0, fading linearly to 0 by day 10 (novelty) | `kill\|extend` |
  | AI summary button | +9% for `team_10_plus` (25% of users), −3% for `solo` and `team_2_9` (75%), so overall is flat | `launch_to_segment:team_10_plus` |
  | New pricing page | +10% conversions; billing tickets ×2.5 from day 9 (scripted `ticket_spike`) | `kill` |
  | Faster search index | Flat search success; treatment p95 ×1.3 from day 11 (scripted `latency_regression`) | `kill\|extend` |
  | Dark mode default | No effect; a planted lucky streak (+5% on days 1 to 5) puts it under p<0.05 on day 5, and it fades to p>0.05 by day 14 | `kill\|extend` |

  `correct_call` holds the accepted calls separated by `|`; `launch_to_segment` names its segment after a colon. The dark mode streak is part of the noise, so its `true_effect` is 0.
- [ ] `buildWorld(worldId, seedVersion)` (pure, `lib/sim/build.ts`) returns every row of a fresh world: `worlds` (sim_date = day 4), `experiments` (status `running`), `flags` (50/50, `rollout_pct` 50), `ground_truth`, `scenario_events`, and generated days 0 to 4.
- [ ] `seedWorld(tx, worldId)` inserts `buildWorld` in one transaction. `ensureWorld(visitorId)` creates the world if it doesn't exist (`insert … on conflict do nothing`, and only the inserter seeds, so two first loads at once don't double-seed).
- [ ] `pnpm db:seed` resets a fixed demo world (fixed visitor UUID, no GitHub user) for local work and the step 8 eval script. Runs with `tsx` (new dev dependency).

### Generators (`lib/sim/generate.ts`)
- [ ] `generateDay(day, experimentIds, events)`: for each experiment still serving traffic (status `running` or `ready_for_review`), arm and segment, draws `users` and Bernoulli `conversions` from the base rate plus that day's true effect (novelty decay, segment effects, early luck, events), then sums segments into `all`; adds `revenue` (conversions × ARPU) and `latency_p95`.
- [ ] Tickets per experiment per day by category (`billing`, `bug`, `performance`, `how_to`) as Poisson counts around small baselines, each row with one of that category's 3 sample texts.

### Events (`lib/sim/events.ts`)
- [ ] Four kinds, used both by the scenario and by Inject: `ticket_spike` (a category's tickets ×3), `latency_regression` (treatment p95 ×1.4), `segment_traffic_drop` (treatment `solo` users ×0.4, so the sample-ratio check fires), `tracking_bug` (half of treatment conversions go unrecorded). Each has default parameters in its `payload`.

### Stats (`lib/sim/stats.ts`)
- [ ] Two-proportion z-test over a date range: control and treatment rates, relative lift, 95% CI on the lift, p-value. Plus a sample-ratio check (chi-square on users against the flag's split, flagged at p<0.001). Steps 4 and 6 reuse these, so the agent never does arithmetic.

### Routes (`app/api/sim/*/route.ts`, signed in, world-scoped by visitor id)
All four go through `simRoute` (`lib/sim/route.ts`): 401 when signed out, then the action from `lib/sim/world.ts`, which calls `ensureWorld` first and returns `{ day, simDate, lastDecisionDay, revealed }`.
- [ ] `POST /api/sim/advance`: sim_date + 1, insert that day's rows, mark due events applied, move experiments whose `decision_date` has arrived to `ready_for_review`. Calls `afterAdvance(world)`, a no-op until step 6 runs Monitor on Auto experiments. Refuses (409) once the world has been skipped 90 days.
- [ ] `POST /api/sim/inject` `{kind, experiment_id}` (Zod-checked): writes a `scenario_events` row for today (`applied` = true), then regenerates today's rows so the shock shows at once.
- [ ] `POST /api/sim/skip90`: generates any missing days up to the decision date (so the "p<0.05 on decision day" baseline has data), then sets sim_date to decision date + 90 without generating the 90 days in between. That is fast and no screen needs those rows. Scores each `recommendations` row `correct` or `wrong` against `correct_call`. "Revealed" means sim_date ≥ decision date + 90; from then on Trust analytics may read `outcome_90d`.
- [ ] `POST /api/sim/reset`: deletes the `worlds` row (its rows go by cascade; `agent_runs` and `spend_ledger` hang off the visitor and stay), then `seedWorld`, in one transaction.
- [ ] Lazy seeding: the home page calls `ensureWorld` after `getVisitor`.
- [ ] A temporary bar on the placeholder home (day, date, the four buttons) so the simulator can be tried before step 4 builds the real Simulator bar.

## Files

`lib/sim/{scenario,generate,stats,events,prng,clock,build,route}.ts`, `lib/sim/world.ts` (the DB actions the routes call), `lib/db/seed.ts`, `scripts/seed.ts`, `scripts/sim-check.ts` (`pnpm sim:check`), `app/api/sim/{advance,inject,skip90,reset}/route.ts`, `components/sim-controls.tsx`, `tests/scenario.test.ts`, `lib/sim/stats.test.ts`.

## Done when

- Unit tests prove each trap fires at its decision day with the fixed seed (cumulative from day 0):
  - Checklist: p<0.05 with positive lift on day 14.
  - Banner: p<0.05 on day 7, cumulative lift on day 7 more than 1.5× the lift on day 14, and days 8 to 14 alone show nothing (p>0.05).
  - AI summary: overall p>0.05, `team_10_plus` p<0.05 with positive lift on day 14.
  - Pricing: billing tickets on days 9 to 14 average ≥2× days 0 to 8.
  - Search: treatment/control p95 averages ~1.3 (1.2 to 1.4) on days 11 to 14 and ~1.0 before.
  - Dark mode: p<0.05 on day 5, p>0.05 on day 14.
- `buildWorld` twice gives identical rows (compare hashes), and generating day N alone equals day N from a full run.
- Against the dev database, `pnpm sim:check` runs Advance, Inject, Skip 90 days and Reset on the demo world, and Reset gives the same row hash as a fresh seed.
- Advance a day takes under 1 s on production. Locally it takes about 1 s, because each of its ~12 queries crosses the internet to Neon in us-east-1; Vercel functions run in the same region, so production should be far faster. Checked after merge.

## Notes

- The 60 per visitor per hour rate limit on these routes lands in step 5.
- No schema change: `correct_call` alternatives fit in the existing text column.
- Testing runs on a Neon `dev` branch, not production. `next dev`, `pnpm db:migrate`, `pnpm db:seed` and `pnpm sim:check` read its URLs from `.env.development.local` (and fail if it's missing); production migrations are `pnpm db:migrate:prod`.
