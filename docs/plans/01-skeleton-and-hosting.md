# Step 1: Skeleton and hosting

**Time box:** 45 min · **Depends on:** nothing · **Spec:** [Architecture and stack](../specs/prototype-technical-spec.md#architecture-and-stack), [Data model](../specs/prototype-technical-spec.md#data-model-and-seeded-scenario)

## Goal

An empty Next.js app is live on Vercel, connected to a Neon Postgres database, with the full Drizzle schema migrated. Later steps only add code; they never change hosting.

## Tasks

- [ ] `pnpm create next-app` in `~/code/steward` (TypeScript, App Router, Tailwind, ESLint, `src/` off). Keep the existing `README.md` and `docs/`.
- [ ] Add dependencies: `drizzle-orm`, `@neondatabase/serverless`, `drizzle-kit` (dev), `zod`, `@anthropic-ai/sdk`, `recharts`, `vitest` (dev).
- [ ] Push to GitHub (private repo) and import it into Vercel.
- [ ] Add Neon from the Vercel Marketplace (`vercel install neon`, or the Storage tab). Confirm `DATABASE_URL` appears in the project env vars, then `vercel env pull .env.local`.
- [ ] Write `lib/db/schema.ts` with every table from the spec: `visitors`, `worlds`, `experiments`, `flags`, `daily_metrics`, `tickets`, `ground_truth`, `scenario_events`, `agent_runs`, `recommendations`, `alerts`, `spend_ledger`, `app_settings`. Every world-scoped table has a `world_id` column and an index on it.
- [ ] Add `lib/db/client.ts` (one Drizzle client over the Neon driver) and `drizzle.config.ts`.
- [ ] Add package scripts: `db:generate`, `db:migrate`, `db:seed` (stub for now), `test`.
- [ ] Generate and run the first migration against Neon.
- [ ] Add `.env.example` with names only: `DATABASE_URL`, `ANTHROPIC_API_KEY`, `ACCESS_CODE`, `ADMIN_CODE`, `COOKIE_SECRET`.
- [ ] Replace the starter home page with a placeholder that reads one row from `app_settings`, to prove the database round trip in production.

## Files

`package.json`, `drizzle.config.ts`, `lib/db/schema.ts`, `lib/db/client.ts`, `drizzle/` (migrations), `.env.example`, `app/page.tsx`.

## Done when

- The Vercel production URL loads and shows a value read from Postgres.
- `pnpm db:migrate` is idempotent (a second run changes nothing).
- No secret is committed; `.env.local` is in `.gitignore`.

## Notes

- Neon's free tier sleeps after inactivity, so the first request after a pause is slow. That's accepted for the demo.
- Leave `ANTHROPIC_API_KEY` unset until step 5, so nothing can spend by accident.
