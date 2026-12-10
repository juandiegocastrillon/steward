import { and, count, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { requestLog } from "@/lib/db/schema";
import { getVisitor } from "@/lib/visitor";
import { SimError } from "./world";

// Anyone can write to the database, so each visitor gets this many simulator
// requests an hour.
export const SIM_REQUESTS_PER_VISITOR_HOUR = 60;

// Shared shell for the /api/sim/* routes: world id = visitor id, at most
// SIM_REQUESTS_PER_VISITOR_HOUR requests per visitor per hour.
export async function simRoute(action: (worldId: string) => Promise<unknown>): Promise<Response> {
  const visitor = await getVisitor();
  if (!visitor) return Response.json({ error: "No visitor cookie. Reload the page." }, { status: 401 });

  const [{ n }] = await db
    .select({ n: count() })
    .from(requestLog)
    .where(and(eq(requestLog.visitorId, visitor.id), gt(requestLog.createdAt, sql`now() - interval '1 hour'`)));
  if (n >= SIM_REQUESTS_PER_VISITOR_HOUR) {
    return Response.json({ error: "Too many simulator actions. Try again in a few minutes." }, { status: 429 });
  }
  await db.insert(requestLog).values({ visitorId: visitor.id, kind: "sim" });

  try {
    return Response.json(await action(visitor.id));
  } catch (e) {
    if (e instanceof SimError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
