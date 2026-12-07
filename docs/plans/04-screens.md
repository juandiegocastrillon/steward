# Step 4: Screens

**Time box:** 60 min · **Depends on:** step 3 · **Spec:** [Screens and API routes](../specs/prototype-technical-spec.md#screens-and-api-routes) · **Design:** [design canvas](https://claude.ai/artifact/5QJCfM39Rn1wNEAYuGSE9f)

## Goal

Home, Review and Setup are built from the design canvas. They are React Server Components that read Postgres directly, and they show the seeded world clearly enough to spot every trap by eye before any agent exists. Trust analytics comes in step 8.

## Tasks

- [ ] `lib/db/queries.ts`: world-scoped reads (experiment list with days running, metrics by day, segment summary, tickets, latest recommendation, open alerts). Steps 6 and 7 reuse these as the agents' tools, so they must never read `ground_truth`.
- [ ] **Simulator bar** (`components/SimulatorBar.tsx`, client): Advance a day, Inject event (small menu), Run agent now (disabled until step 6), Skip 90 days, Reset (with a confirm). It has a dashed border and a "Simulator" label, shows the current sim date, and calls `router.refresh()` after each action.
- [ ] **Home** `/`: experiment cards with name, status, Ask/Auto badge, days running, alert badge, "Ready for review" on decision day, and a link to the flag (a fake Amplitude Experiment URL is fine). Also a budget meter placeholder ("$0.00 of $3.00 today") and the access-code box for visitors without access (it posts to `/api/access`).
- [ ] **Review** `/experiments/[id]`:
  - Recharts line chart of the primary metric by arm and day.
  - Results summary (lift, CI, p), segment table, tickets by category with samples, and the guardrail metrics.
  - Empty slots for Monitor alerts, the recommendation card and the live agent panel.
- [ ] **Setup** `/experiments/[id]/settings`: a plain form with flag picker, Ask/Auto, Auto permissions (checkboxes: may stop, may extend, may launch up to N%), guardrails, decision date, a confidence threshold, and "Context for Claude" (textarea). Saves via `PATCH /api/experiments/[id]` with Zod validation.
- [ ] **About panel**: says the world is simulated and the traps are planted, and that only Run agent now costs money.

## Files

`app/page.tsx`, `app/experiments/[id]/page.tsx`, `app/experiments/[id]/settings/page.tsx`, `app/api/experiments/[id]/route.ts`, `components/*`, `lib/db/queries.ts`.

## Done when

- Clicking Advance a day through day 14 shows each trap on the Review screen: the novelty fade, the segment split, the ticket spike, the latency jump and the day-5 dark mode blip.
- Settings changes persist and survive Advance a day; Reset restores the defaults.
- The pages work on a laptop-width screen (mobile is out of scope).

## Notes

- Keep components dumb and data-shaped; the canvas is the visual reference, not a pixel spec.
- Use `export const dynamic = "force-dynamic"` (or `no-store` fetches) so pages never serve a stale world.
