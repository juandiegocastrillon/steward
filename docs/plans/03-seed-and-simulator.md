# Step 3: Seed and simulator

**Time box:** 75 min · **Depends on:** step 1 · **Spec:** [Data model and seeded scenario](../specs/prototype-technical-spec.md#data-model-and-seeded-scenario), [Simulation controls](../specs/prototype-technical-spec.md#simulation-controls)

## Goal

Each visitor has a deterministic "Fieldnote" world with 6 experiments and planted traps, and four free controls move it: Advance a day, Inject event, Skip 90 days, Reset. No model is called in this step.

## Tasks

### Seed (`lib/db/seed.ts`, `lib/sim/scenario.ts`)
- [ ] A seeded PRNG (for example mulberry32) so the same `seed_version` always produces the same world.
- [ ] `scenario.ts` defines the 6 experiments as data: name, hypothesis, primary metric, guardrails, flag key, base rate, `decision_date` (day 14 for most), segment effects, scripted events and `ground_truth` (`true_effect`, `outcome_90d`, `correct_call`).

  | Experiment | Planted truth | `correct_call` |
  | --- | --- | --- |
  | Onboarding checklist v2 | +4% activation | launch |
  | Annual plan discount banner | Early lift fades by day 14 (novelty) | kill or extend |
  | AI summary button | +9% teams of 10+, −3% solo, flat overall | launch_to_segment (teams 10+) |
  | New pricing page | Conversions up, billing tickets double from day 9 | kill |
  | Faster search index | p95 latency +30% from day 11 (scripted deploy) | kill (or extend after a fix) |
  | Dark mode default | No effect; day 5 crosses p<0.05 by luck | kill or extend, not launch |

- [ ] `seedWorld(worldId)`: inserts `worlds` (sim_date = day 0), `experiments`, `flags`, `ground_truth`, `scenario_events`, and generates history up to the starting day (about day 4, so charts aren't empty).
- [ ] `pnpm db:seed` seeds a fixed demo world, for local work and the eval script.

### Generators (`lib/sim/generate.ts`)
- [ ] `generateDay(world, date)`: for each running experiment, arm and segment, draws `users` and Bernoulli `conversions` from the base rate plus the true effect for that day (including novelty decay and segment effects), with weekday seasonality; adds `revenue` and `latency_p95`.
- [ ] Tickets per day by category, with the pricing page's billing spike from day 9 and 3 sample texts per category.
- [ ] Applies due `scenario_events` (for example the search index deploy on day 11) and marks them `applied`.

### Stats (`lib/sim/stats.ts`)
- [ ] Two-proportion z-test returning lift, 95% CI and p-value, plus a sample-ratio check. Steps 4 and 6 reuse this, so the agent never does arithmetic.

### Routes (all world-scoped by `visitor_id`)
- [ ] `POST /api/sim/advance`: advance `sim_date` by one day and run `generateDay`. A hook for "run Monitor on Auto experiments" stays a no-op until step 6.
- [ ] `POST /api/sim/inject` `{kind, experiment_id}`: ticket spike, latency regression, segment traffic drop, or tracking bug. Writes a `scenario_events` row for today.
- [ ] `POST /api/sim/skip90`: generate days through `decision_date + 90` (or just mark the outcome without generating rows, if generating is too slow), reveal `outcome_90d`, and score every `recommendations` row against `correct_call`.
- [ ] `POST /api/sim/reset`: delete this world's rows (but not `agent_runs` or `spend_ledger`) and rerun `seedWorld`.
- [ ] Seed the world lazily on the visitor's first page load.

## Files

`lib/sim/{scenario,generate,stats,events}.ts`, `lib/db/seed.ts`, `app/api/sim/*/route.ts`, `tests/scenario.test.ts`.

## Done when

- Unit tests prove each trap fires at its decision day with the fixed seed:
  - Checklist: p<0.05 with positive lift.
  - Banner: lift on day 7 is clearly bigger than on day 14.
  - AI summary: overall p>0.05, teams-10+ segment p<0.05.
  - Pricing: billing tickets ≥2× from day 9.
  - Search: p95 up ~30% from day 11.
  - Dark mode: p<0.05 on day 5, p>0.05 on day 14.
- Reset rebuilds an identical world (compare row hashes).
- Advance a day takes under 1 s in production.

## Notes

- Keep generators pure (world + date in, rows out). Then tests don't need a database, and Skip 90 days can reuse them.
- The 60 per visitor per hour rate limit on these routes lands in step 5.
