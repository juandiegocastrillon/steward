import { createHmac, timingSafeEqual } from "node:crypto";

// The access code gates agent runs; the admin code shows the kill switch.
// The cookie holds an HMAC of the current code, never the code itself, so
// changing ACCESS_CODE (or ADMIN_CODE) and redeploying locks out every old cookie.
// Never log a code or a cookie value.

export const ACCESS_COOKIE = "steward_access";
export const ADMIN_COOKIE = "steward_admin";
export const CODE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days, in seconds

export type CodeKind = "access" | "admin";

type CookieReader = { get(name: string): { value: string } | undefined };

function secret(): string {
  const s = process.env.COOKIE_SECRET;
  if (!s) throw new Error("COOKIE_SECRET is not set");
  return s;
}

function expectedCode(kind: CodeKind): string | undefined {
  return kind === "admin" ? process.env.ADMIN_CODE : process.env.ACCESS_CODE;
}

export function hashCode(code: string): string {
  return createHmac("sha256", secret()).update(code).digest("base64url");
}

// HMACs have a fixed length, so timingSafeEqual never sees a length mismatch.
function safeEqual(a: string, b: string): boolean {
  const ha = createHmac("sha256", secret()).update(a).digest();
  const hb = createHmac("sha256", secret()).update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function checkCode(input: string | null | undefined, kind: CodeKind): boolean {
  const expected = expectedCode(kind);
  if (!expected || !input) return false;
  return safeEqual(input, expected);
}

function cookieMatches(cookies: CookieReader, name: string, kind: CodeKind): boolean {
  const expected = expectedCode(kind);
  const value = cookies.get(name)?.value;
  if (!expected || !value) return false;
  return safeEqual(value, hashCode(expected));
}

export function hasAccess(cookies: CookieReader): boolean {
  return cookieMatches(cookies, ACCESS_COOKIE, "access");
}

export function isAdmin(cookies: CookieReader): boolean {
  return cookieMatches(cookies, ADMIN_COOKIE, "admin");
}

export const codeCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: CODE_COOKIE_MAX_AGE,
};
