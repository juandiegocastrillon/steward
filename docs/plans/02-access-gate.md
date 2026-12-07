# Step 2: Access gate

**Time box:** 15 min · **Depends on:** step 1 · **Spec:** [Access and cost controls](../specs/prototype-technical-spec.md#access-and-cost-controls)

## Goal

Anyone can open the site, but only a browser holding the access code can reach the agent routes. There are no accounts and no usernames.

## Tasks

- [ ] `lib/access.ts`:
  - `hashCode(code)`: HMAC-SHA256 of the code with `COOKIE_SECRET`.
  - `checkCode(input)`: constant-time compare (`crypto.timingSafeEqual`) against `ACCESS_CODE`, or `ADMIN_CODE` for admin.
  - `hasAccess(request)`: true when the `steward_access` cookie equals `hashCode(ACCESS_CODE)`. Because the cookie holds a hash of the current code, changing `ACCESS_CODE` locks out every old cookie.
  - `isAdmin(request)`: same check for a `steward_admin` cookie against `ADMIN_CODE`.
- [ ] Request middleware (`middleware.ts`, or `proxy.ts` if the installed Next.js version uses that name):
  - If there's no `visitor_id` cookie, set one (random UUID, httpOnly, 1 year).
  - If the URL has `?code=…` and it checks out, set `steward_access` (httpOnly, Secure, SameSite=Lax, 30 days), then redirect to the same URL without the parameter. Do the same for `?admin=…`.
  - A wrong code is dropped quietly, with no hint that it was wrong.
- [ ] `POST /api/access`: takes `{code}` from the typed form, sets the same cookie, returns `{ok}`. It is rate limited to 10 tries per visitor per hour, using a simple count table or `agent_runs`-style query; a full limiter comes in step 5.
- [ ] `lib/agents/guard.ts` (first version): `requireAccess(request)` returns 403 "Agent runs need the access code" when `hasAccess` is false. Step 5 extends this into the full guard.
- [ ] Stub `POST /api/agents/monitor` and `/api/agents/review` that call the guard and return 501 "not built yet".
- [ ] Insert the `visitors` row lazily on first server read (`has_access`, `is_admin`, `last_seen`).
- [ ] Add `ACCESS_CODE`, `ADMIN_CODE` and `COOKIE_SECRET` to Vercel env vars (Production and Preview) and redeploy.

## Files

`lib/access.ts`, `middleware.ts` (or `proxy.ts`), `app/api/access/route.ts`, `lib/agents/guard.ts`, `app/api/agents/*/route.ts`.

## Done when

- In production, with no cookie: `curl -X POST /api/agents/review` returns 403.
- Opening `/?code=<ACCESS_CODE>` lands on `/` with a clean URL, and the same request now returns 501.
- After changing `ACCESS_CODE` in Vercel and redeploying, the old cookie gets 403 again.
- Unit tests for `checkCode` (right, wrong, wrong length) pass.

## Notes

- Cookie names and lifetimes are in the spec; keep them identical so the README stays correct.
- Never log the code or the cookie value.
