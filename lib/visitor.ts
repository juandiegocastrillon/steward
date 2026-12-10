import { cookies } from "next/headers";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { visitors } from "@/lib/db/schema";
import { readVisitorCookie, VISITOR_COOKIE } from "@/lib/visitor-cookie";

export type Visitor = { id: string };

// The visitor behind this request's `steward_visitor` cookie, or null when it has
// none (the proxy sets one on every page and API request, so null is rare).
// Upserts the `visitors` row on every call, so it exists from the first server
// read and `last_seen` stays current for the cleanup cron. Cached per request.
export const getVisitor = cache(async function getVisitor(): Promise<Visitor | null> {
  const id = readVisitorCookie((await cookies()).get(VISITOR_COOKIE)?.value);
  if (!id) return null;
  await db
    .insert(visitors)
    .values({ id })
    .onConflictDoUpdate({ target: visitors.id, set: { lastSeen: sql`now()` } });
  return { id };
});
