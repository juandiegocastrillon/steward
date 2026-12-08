import { createNeonAuth } from "@neon/auth/next/server";

// Neon Auth (managed Better Auth) does GitHub sign-in. Neon hosts the auth
// server; this app only proxies to it and reads the session.
export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
});
