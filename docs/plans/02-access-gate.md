# Step 2: Sign-in and access gate

**Depends on:** step 1 · **Spec:** [Access and cost controls](../specs/prototype-technical-spec.md#access-and-cost-controls)

## Goal

Visitors sign in with GitHub, so each one has a stable visitor ID and world across browsers. Signed in, anyone can use the simulator; only a browser holding the access code can reach the agent routes.

## Tasks

- [ ] Neon Auth (`@neon/auth`):
  - `lib/auth/server.ts`: `createNeonAuth({ baseUrl: NEON_AUTH_BASE_URL, cookies: { secret: NEON_AUTH_COOKIE_SECRET } })`.
  - `lib/auth/client.ts`: `createAuthClient()`; the sign-in button calls `authClient.signIn.social({ provider: "github", callbackURL: "/" })`.
  - `app/api/auth/[...path]/route.ts`: `export const { GET, POST } = auth.handler()`.
- [ ] `lib/access.ts`:
  - `hashCode(code)`: HMAC-SHA256 of the code with `COOKIE_SECRET`.
  - `checkCode(input, kind)`: constant-time compare (`crypto.timingSafeEqual` on HMACs, so length differences are safe) against `ACCESS_CODE`, or `ADMIN_CODE` for admin.
  - `hasAccess(cookies)`: true when the `steward_access` cookie equals `hashCode(ACCESS_CODE)`. Because the cookie holds a hash of the current code, changing `ACCESS_CODE` locks out every old cookie.
  - `isAdmin(cookies)`: same check for a `steward_admin` cookie against `ADMIN_CODE`.
- [ ] `proxy.ts` (Next 16's name for middleware; runs on Node.js):
  - If the URL has `?code=…` or `?admin=…` and it checks out, set `steward_access` / `steward_admin` (httpOnly, Secure, SameSite=Lax, 30 days). Either way, redirect to the same URL without the parameter; a wrong code is dropped quietly.
  - Then Neon Auth's middleware sends signed-out visitors to `/` from every page except `/` and `/api/auth/*`. If the two don't compose cleanly, do the sign-in check in the app layout instead.
  - Matcher skips `_next/static`, `_next/image` and `favicon.ico`.
- [ ] `lib/visitor.ts`: `getVisitor()` reads the Neon Auth session and upserts the `visitors` row by `auth_user_id` (`has_access`, `is_admin`, `last_seen`). Returns null when signed out.
- [ ] Migration `0002` (additive): `visitors.auth_user_id text unique`; new `access_attempts` table (`id`, `visitor_id`, `created_at`, indexed on visitor and time). `visitors.id` stays a UUID, so other tables don't change.
- [ ] `POST /api/access`: signed in only. Takes `{code}` from the typed form, sets the same cookie, returns `{ok}`. Rate limited to 10 tries per visitor per hour (429) via `access_attempts`; a full limiter comes in step 5.
- [ ] `lib/agents/guard.ts` (first version): `requireAccess()` returns 401 "Sign in with GitHub" when signed out and 403 "Agent runs need the access code" when `hasAccess` is false. Step 5 extends this into the full guard.
- [ ] Stub `POST /api/agents/monitor` and `/api/agents/review` that call the guard and return 501 "not built yet".
- [ ] Home page: signed out, the product name, one line on what it is and "Sign in with GitHub". Signed in, the GitHub name, sign out, locked/unlocked status and the code form. The real Run agent box comes in step 4.
- [ ] Unit tests: `checkCode` (right, wrong, wrong length, admin vs access) and rotation (an old cookie fails after the code changes).
- [ ] Generate `ACCESS_CODE`, `ADMIN_CODE`, `COOKIE_SECRET` and `NEON_AUTH_COOKIE_SECRET`, add them to Vercel env vars (Production and Preview) without printing them, and `vercel env pull`.

## Manual setup (owner)

1. Create a GitHub OAuth app (GitHub → Settings → Developer settings → OAuth Apps) with callback URL `{NEON_AUTH_BASE_URL}/callback/github`. One app covers dev, preview and prod, since they share one Neon branch.
2. Neon Console → Settings → Auth → OAuth providers → add GitHub with the client ID and secret.
3. Neon Console → Auth → Domains: add `https://steward-ruddy-eight.vercel.app` and the PR's preview branch URL. Localhost is trusted by default.

## Files

`lib/auth/server.ts`, `lib/auth/client.ts`, `app/api/auth/[...path]/route.ts`, `lib/access.ts`, `lib/visitor.ts`, `proxy.ts`, `app/api/access/route.ts`, `lib/agents/guard.ts`, `app/api/agents/*/route.ts`, `drizzle/0002_*.sql`.

## Done when

- Signed out: pages redirect to `/`, and `curl -X POST /api/agents/review` returns 401.
- Signed in without the code: 403. Opening `/?code=<ACCESS_CODE>` lands on `/` with a clean URL, and the same request returns 501.
- The same GitHub account in a second browser gets the same `visitors` row.
- A wrong code sets no cookie; the 11th typed try in an hour gets 429.
- After changing `ACCESS_CODE` (tested locally), the old cookie gets 403 again.
- Unit tests pass; `pnpm lint` and `pnpm build` pass; the PR preview shows the same sign-in → 403 → code → 501 flow.

## Notes

- Cookie names and lifetimes are in the spec; keep them identical so the README stays correct.
- Never log the code or the cookie value.
- The Neon docs don't say whether the session exposes the GitHub login, only the display name; check after the first sign-in. The visitor ID doesn't need it.
