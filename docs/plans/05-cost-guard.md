# Step 5: Cost guard

**Depends on:** step 2 · **Spec:** [Access and cost controls](../specs/prototype-technical-spec.md#access-and-cost-controls)

## Goal

Every agent run passes one guard that checks access, the kill switch, budgets and rate limits, and holds a world lock. Every model call is metered into `spend_ledger`. After this step, connecting a real API key is safe.

## Tasks

### Spend ceiling (manual, before any real call)
- [ ] Confirm the Ultra plan has been active for 7 days, then link its monthly API credit to a **dedicated** Console organization with no purchased credits and auto-reload **off**. ([Help article](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans).)
- [ ] Create the app's API key in that organization and add it as `ANTHROPIC_API_KEY` in Vercel (Production only).

### Metering (`lib/agents/cost.ts`)
- [ ] A price table: Opus 5.5 at $4 in / $20 out per million tokens, Haiku 5.5 at $0.10 / $0.50. Cache reads and writes are priced per the [pricing page](https://platform.claude.com/docs/en/about-claude/pricing); check the multipliers there and don't hard-code them from memory.
- [ ] `costOf(model, usage)` from a response's `usage` (input, output, cache-read and cache-write tokens).
- [ ] `worstCase(agent)`: the cost if the run uses every capped token, based on `max_tokens` times the call cap plus the estimated input.

### Guard (`lib/agents/guard.ts`, extending step 2)
Run in this order, returning a clear message for each failure:
1. Signed in (from step 2) → 401 "Sign in with GitHub"; access cookie → 403 "Agent runs need the access code".
2. `app_settings.agents_enabled` → 503 "Agents are paused".
3. App budget: the sum of `spend_ledger` this month, plus the reservation, must stay ≤ $40 → 402.
4. Visitor budget: the visitor's sum today (UTC), plus the reservation, must stay ≤ $3 → 402 "Daily budget used: resets at midnight UTC".
5. Rate: ≤10 runs per visitor in the last hour and ≤60 app-wide → 429.
6. World lock: `SELECT … FROM worlds WHERE id = $1 FOR UPDATE NOWAIT`, or an `agent_runs` row with status `running` → 409 "A run is already in progress".

- [ ] **Reserve, then settle:** inside the same transaction, insert `agent_runs` (status `running`) and a `spend_ledger` row holding the worst-case cost. When the run ends, update that ledger row to the real cost. A `finally` block makes sure a crashed run still settles: to the real cost when usage is known, otherwise it keeps the reservation.
- [ ] Rate limit the simulator routes to 60 per visitor per hour, using a small `request_log` table or a counter on `visitors`.

### Kill switch and meter
- [ ] `POST /api/admin/agents {enabled}`, allowed only with the admin cookie. Show a toggle on Home only to admin browsers.
- [ ] Home budget meter: "You've used $X of $3.00 today", read from the ledger.

### Cleanup
- [ ] A daily Vercel cron (`vercel.json` `crons`) calls `/api/cron/cleanup`, which deletes worlds with `last_seen` older than 14 days. Protect it with `CRON_SECRET`.

## Files

`lib/agents/{guard,cost}.ts`, `app/api/admin/agents/route.ts`, `app/api/cron/cleanup/route.ts`, `vercel.json`, a migration if `request_log` is added.

## Done when

- Tests cover each guard branch, faking the database or using a test schema.
- Two concurrent requests to a stubbed agent route: one gets 409.
- Lowering the visitor budget to $0.01 in a test blocks the second run with 402.
- The kill switch blocks runs immediately, with no redeploy.

## Notes

- The $200 credit is the hard backstop. App budgets are a second line meant to keep one reviewer or a leaked code from using it all.
- Placeholder numbers ($40 a month, $3 a day) are still open questions in the spec. Keep them in one `config.ts`.
