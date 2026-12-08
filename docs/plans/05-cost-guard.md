# Step 5: Cost guard

**Depends on:** step 2 · **Spec:** [Access and cost controls](../specs/prototype-technical-spec.md#access-and-cost-controls)

## Goal

Every agent run passes one guard that checks access, the kill switch, budgets and rate limits, and holds a world lock. Every model call is metered into `spend_ledger`. After this step, connecting a real API key is safe.

## Tasks

### Spend ceiling (manual, before any real call; Juan Diego's tasks)
- [ ] Confirm the Ultra plan has been active for 7 days, then link its monthly API credit to a **dedicated** Console organization with no purchased credits and auto-reload **off**. ([Help article](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans).)
- [ ] Create the app's API key in that organization and add it as `ANTHROPIC_API_KEY` in Vercel (Production only).

### Metering (`lib/agents/cost.ts`)
- [x] A price table from the [pricing page](https://platform.claude.com/docs/en/about-claude/pricing), checked 2026-12-08: Sonnet 5.5 (Review, chosen over Opus 5.5 to keep the demo cheap) $2 in / $10 out per million tokens, cache reads $0.10 (0.05×), cache writes $2.50 (5 min) / $4 (1 h); Haiku 5.5 $0.10 / $0.50, cache reads $0.01, writes $0.125 / $0.20, and 5× all of those for a prompt over 100,000 tokens.
- [x] `costOf(model, usage)` from a response's `usage` (input, output, cache-read and cache-write tokens, with the 1-hour share of writes from `cache_creation`).
- [x] A per-run dollar ceiling (Review $0.30, Monitor $0.02), enforced by `RunMeter.canAfford()`, which the agent loop calls before each model call; it also enforces the call cap.
- [x] `worstCase(agent)`: the lower of every allowed call at its worst (`max_tokens` plus the estimated input, times the call cap + 1) and the run ceiling. Without the ceiling, Review would reserve about $1.26 of the $3 daily budget per run.

### Guard (`lib/agents/guard.ts`, with `limits.ts` for the pure checks and `route.ts` for the route wrapper)
Run in this order, returning a clear message for each failure:
1. Signed in (from step 2) → 401 "Sign in with GitHub"; access cookie → 403 "Agent runs need the access code".
2. `app_settings.agents_enabled` → 503 "Agents are paused".
3. App budget: the sum of `spend_ledger` this month, plus the reservation, must stay ≤ $40 → 402.
4. Visitor budget: the visitor's sum today (UTC), plus the reservation, must stay ≤ $3 → 402 "Daily budget used: resets at midnight UTC".
5. Rate: ≤10 runs per visitor in the last hour and ≤60 app-wide → 429.
6. World lock: `SELECT … FROM worlds WHERE id = $1 FOR UPDATE NOWAIT`, or an `agent_runs` row with status `running` started in the last 5 minutes → 409 "A run is already in progress". Older `running` rows were killed by the 120 s function timeout before `finally` could settle them, so they no longer block.

- [x] **Reserve, then settle:** inside the same transaction, insert `agent_runs` (status `running`) and one `spend_ledger` row per run holding the worst-case cost. When the run ends, update that row to the real cost. A `finally` block makes sure a crashed run still settles: to the real cost when usage is known, otherwise it keeps the reservation.
- [x] Rate limit the simulator routes (and settings saves) to 60 per visitor per hour, using a small `request_log` table (migration 0004, which also adds `agent_runs.cache_write_tokens`).

### Kill switch and meter
- [x] `POST /api/admin/agents {enabled}`, allowed only with the admin cookie. Show a toggle on Home only to admin browsers.
- [x] Budget meter in the sidebar on every screen: "You've used $X of $3.00 today", read from the ledger (a run in progress counts at its reservation).

### Cleanup
- [x] A daily Vercel cron (`vercel.json` `crons`, 03:00 UTC) calls `/api/cron/cleanup`, which deletes the worlds of visitors whose `last_seen` is older than 14 days (world rows cascade; `agent_runs` and `spend_ledger` stay) and `request_log` rows older than a day. Protected by `CRON_SECRET`.

## Files

`lib/agents/{config,cost,limits,guard,route}.ts`, `lib/cleanup.ts`, `app/api/admin/agents/route.ts`, `app/api/cron/cleanup/route.ts`, `components/kill-switch.tsx`, `vercel.json`, `drizzle/0004_cost_guard.sql`, `scripts/guard-check.ts` (`pnpm guard:check`, dev branch only), `tests/{cost,limits}.test.ts`.

## Done when

- Tests cover each guard branch, faking the database or using a test schema.
- Two concurrent requests to a stubbed agent route: one gets 409.
- Lowering the visitor budget to $0.01 in a test blocks the second run with 402.
- The kill switch blocks runs immediately, with no redeploy.

## Notes

- The $200 credit is the hard backstop. App budgets are a second line meant to keep one reviewer or a leaked code from using it all.
- Placeholder numbers ($40 a month, $3 a day) are still open questions in the spec. They live in `lib/agents/config.ts`.
- The agent routes stay 501 stubs, but they already go through the full guard and settle a no-op run to $0.
