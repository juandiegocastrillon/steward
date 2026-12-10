import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

// The anonymous visitor cookie: `<uuid>.<hmac>`, signed with COOKIE_SECRET so a
// visitor can't pick someone else's world id. The proxy sets it on the first
// request without a valid one; lib/visitor.ts reads it. Never log the value.

export const VISITOR_COOKIE = "steward_visitor";
export const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year, in seconds

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function secret(): string {
  const s = process.env.COOKIE_SECRET;
  if (!s) throw new Error("COOKIE_SECRET is not set");
  return s;
}

function sign(id: string): string {
  return createHmac("sha256", secret()).update(`visitor:${id}`).digest("base64url");
}

export function newVisitorCookie(): { id: string; value: string } {
  const id = randomUUID();
  return { id, value: `${id}.${sign(id)}` };
}

// The visitor id in a cookie value, or null when it is missing, malformed or forged.
export function readVisitorCookie(value: string | undefined | null): string | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot < 0) return null;
  const id = value.slice(0, dot);
  if (!UUID.test(id)) return null;
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(id));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return id;
}

export const visitorCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: VISITOR_COOKIE_MAX_AGE,
};
