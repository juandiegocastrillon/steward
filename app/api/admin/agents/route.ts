import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { appSettings } from "@/lib/db/schema";
import { getVisitor } from "@/lib/visitor";

const body = z.object({ enabled: z.boolean() });

// The kill switch: {enabled} turns every agent run on or off at once, no redeploy.
// Only a signed-in browser holding the admin cookie may flip it.
export async function POST(request: Request) {
  const visitor = await getVisitor();
  if (!visitor) return Response.json({ error: "Sign in with GitHub" }, { status: 401 });
  if (!visitor.isAdmin) return Response.json({ error: "Admins only" }, { status: 403 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send {enabled: true | false}" }, { status: 400 });

  const value = parsed.data.enabled;
  await db
    .insert(appSettings)
    .values({ key: "agents_enabled", value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: sql`now()` } });
  return Response.json({ enabled: value });
}
