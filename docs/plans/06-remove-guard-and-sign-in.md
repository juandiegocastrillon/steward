# Step 6: Remove the cost guard and sign-in

**Depends on:** step 5 · **Merges first** · **Spec:** [Architecture](../specs/prototype-technical-spec.md#architecture-and-stack)

## Goal

With scripted agents there is no spend to protect, so strip the access code, cost guard, kill switch and GitHub sign-in, and give each browser its own world with an anonymous cookie.

## Tasks

- [ ] `proxy.ts`: drop Neon Auth and the `?code=`/`?admin=` handling. Set `steward_visitor` (UUID + HMAC with `COOKIE_SECRET`, httpOnly, 1 year) when the request has no valid one.
- [ ] `lib/visitor.ts` / `lib/session.ts`: find or create the `visitors` row from the cookie and seed its world on first visit.
- [ ] Delete: `lib/auth/`, `app/auth/`, `app/api/auth/`, `app/api/access/`, `app/api/admin/`, `lib/access.ts` (+ test), `components/{access-code-form,kill-switch,sign-in-button}.tsx`, `lib/agents/{config,cost,guard,limits,route}.ts`, `scripts/guard-check.ts`, `tests/{cost,limits}.test.ts`.
- [ ] Leave `app/api/agents/monitor` and `review` as plain 501 stubs with no guard. Step 7 replaces them.
- [ ] Sidebar: remove the budget card, code box and sign-out. Keep the simulated sources and the About panel, and add "Claude's responses are scripted for this demo".
- [ ] Schema and migration `0005`:
  - drop `spend_ledger`, `app_settings`, access attempts;
  - drop `visitors.auth_user_id`, `has_access`, `is_admin`;
  - in `agent_runs`, replace `visitor_id` with `world_id` (cascade), drop the token, cost, model and status columns, rename `transcript` to `steps`, and add `sim_day`.
- [ ] Remove `@neon/auth` and `@anthropic-ai/sdk` from package.json. In `.env.example`, keep `DATABASE_URL`, `COOKIE_SECRET` and `CRON_SECRET`.
- [ ] Cleanup cron: delete visitors idle 14 days (worlds cascade).
- [ ] Simulator rate limit (`request_log`) stays.
- [ ] Spec and plans: commit `docs/specs/prototype-technical-spec.md` and `docs/plans/` from `/mnt/project-files/steward-docs/docs/` in this PR. Delete the old 06 to 08 plans.

## Done when

- A fresh browser opens the app with no sign-in and gets its own world; a second browser gets a different one.
- `pnpm test`, `pnpm lint` and `pnpm build` pass, and nothing imports the removed modules.
- Migration runs on the Neon `dev` branch; prod migration runs after merge (`pnpm db:migrate:prod`), and the Vercel env vars no longer needed are listed in the PR for removal.
