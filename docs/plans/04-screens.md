# Step 4: Screens

**Depends on:** step 3 · **Spec:** [Screens and API routes](../specs/prototype-technical-spec.md#screens-and-api-routes) · **Design:** [design canvas](https://claude.ai/artifact/5QJCfM39Rn1wNEAYuGSE9f)

## Goal

Home, Review and Setup are built from the design canvas. They are React Server Components that read Postgres directly, and they show the seeded world clearly enough to spot every trap by eye before any agent exists. Trust analytics comes in step 8.

## Design

- **Look.** The canvas's look, not its pixels: ivory ground, panel grey sidebar, white cards, slate ink, clay accent; Source Serif 4 headings, Inter body, JetBrains Mono flag keys (`next/font/google`). Colors are Tailwind theme tokens in `app/globals.css`. Light only.
- **Shell.** `app/(app)/layout.tsx` wraps every signed-in page: a left sidebar (nav with Trust analytics greyed until step 8, budget meter, access-code box, simulated sources, About panel, sign out) and the Simulator bar on top. `lib/session.ts` `currentWorld()` (cached per request) waits for the request with `connection()`, redirects signed-out visitors, and seeds the world on first visit.
- **Always fresh.** `cacheComponents` is on, so there is no `dynamic = "force-dynamic"` segment config: each world-dependent part awaits `connection()` inside `<Suspense>`, which keeps the page shell static and the world data per request.
- **Flag links** open the flag on the experiment's Setup page (rollout and variants), not a fake Amplitude URL that would 404.
- **Goal.** Each experiment states its hypothesis as hard numbers on the primary metric: `baseline_rate` (before the test; null for a metric with no history) and `target_rate` (new columns, migration `0003`), set before the test and separate from the hidden truth (checklist 30.0% → 31.5%, banner 8.0% → 9.2%, AI summary 25.0% → 26.5%, pricing 6.0% → 6.5%, search 55.0% → 56.5%, dark mode 40.0% → 41.0%). Review shows the goal in the header, a tile saying whether the treatment arm's rate has reached the target (with a 95% interval on that rate), and baseline and target lines on the daily rate chart; Home shows "31.2% vs 31.5% target"; Setup edits both.
- **Settings.** `auto_permissions` is `{may_stop, may_extend, may_launch, max_launch_pct ∈ 10/25/50/100}`; the confidence threshold is 50 to 95%; the decision date is day 7 to 28. The seed writes the defaults (Ask, may stop, may extend, may not launch, 50%, 80%), so Reset restores them. Saving runs under the world lock, re-derives the status (a decision date that has passed makes the experiment ready for review, a later one makes it running again) and is refused after Skip 90 days.

## Tasks

- [x] `lib/db/queries.ts`: world-scoped reads (experiment list with days running and the result so far, metrics by day, results summary, cumulative lift by day, segment summary, tickets by day with samples, flags, latest recommendation, open alerts). Every read stops at the world's `sim_date`. Steps 6 and 7 reuse these as the agents' tools, so they never read `ground_truth`. The arithmetic lives in pure helpers (`lib/sim/series.ts`) on top of `lib/sim/stats.ts`.
- [x] **Simulator bar** (`components/simulator-bar.tsx`, client): Advance a day, Inject event (small menu, defaulting to the experiment on screen), Run agent now (disabled until step 6), Skip 90 days, Reset (with an inline "Yes, reset" confirm, not `confirm()`). It has a dashed border and a "Simulator" label, shows the day and sim date, and calls `router.refresh()` after each action. Replaces the step 3 bar.
- [x] **Home** `/`: "Ready for review" cards on decision day; a Running table with mode badge, "Day N of 14", primary metric so far (lift, p or "not yet significant"), Monitor column and flag link; a Decided list once there are calls; the Monitor feed. Budget meter placeholder ("$0.00 of $3.00 today") and the access-code box (posts to `/api/access`) sit in the sidebar.
- [x] **Review** `/experiments/[id]`:
  - Header: primary metric, goal (baseline → target rate) and guardrails.
  - Results in hard numbers, not relative lift: treatment rate with its 95% interval, control rate, target (reached, short, or too close to call), treatment minus control in points with its CI and p, and the traffic split. Each primary metric is a rate over the users exposed so far, and a one-line definition says what it counts.
  - Recharts: the running rate of each arm from day 0 to each day (the aggregate a goal is set on), with a 95% band on treatment and baseline and target lines; a collapsed drill-in shows each day on its own (novelty fade, early-peeking trap).
  - Segment table in hard numbers (control, treatment with interval, difference in points, p), guardrails: p95 latency by arm, tickets per day by category with samples, revenue per user.
  - Empty slots for the recommendation card, Your decision, Monitor alerts and the live agent panel.
- [x] **Setup** `/experiments/[id]/settings`: a plain form with baseline and target rate, Ask/Auto, Auto permissions (may stop, may extend, may launch, up to N%), confidence threshold, guardrails, decision date, flag picker and "Context for Claude". Saves via `PATCH /api/experiments/[id]` with Zod validation (`lib/experiments.ts`, shared with the form).
- [x] **About panel** (sidebar): says the world is simulated and the traps are planted, and that only Run agent now costs money.

## Files

`app/(app)/layout.tsx`, `app/(app)/page.tsx`, `app/(app)/experiments/[id]/page.tsx`, `app/(app)/experiments/[id]/settings/page.tsx`, `app/api/experiments/[id]/route.ts`, `components/{simulator-bar,sidebar,nav-links,charts,settings-form,ui}.tsx`, `lib/db/queries.ts`, `lib/sim/series.ts`, `lib/experiments.ts`, `lib/labels.ts`, `lib/session.ts`, `scripts/sim-check.ts`.

## Done when

- Clicking Advance a day through day 14 shows each trap on the Review screen: the novelty fade, the segment split, the ticket spike, the latency jump and the day-5 dark mode blip.
- Settings changes persist and survive Advance a day; Reset restores the defaults.
- The pages work on a laptop-width screen (mobile is out of scope).

## Notes

- Keep components dumb and data-shaped; the canvas is the visual reference, not a pixel spec.
- `pnpm sim:check` (dev branch) checks each trap through the same queries the Review screen uses, that settings survive Advance, and that Reset restores the defaults.
