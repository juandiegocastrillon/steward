import { and, count, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { ACCESS_COOKIE, checkCode, codeCookieOptions, hashCode } from "@/lib/access";
import { db } from "@/lib/db/client";
import { accessAttempts, visitors } from "@/lib/db/schema";
import { getVisitor } from "@/lib/visitor";

const TRIES_PER_HOUR = 10;
const body = z.object({ code: z.string().max(200) });

// Check a typed access code and set the access cookie.
export async function POST(request: Request) {
  const visitor = await getVisitor();
  if (!visitor) return Response.json({ error: "Sign in with GitHub" }, { status: 401 });

  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send {code}" }, { status: 400 });

  const [{ tries }] = await db
    .select({ tries: count() })
    .from(accessAttempts)
    .where(
      and(
        eq(accessAttempts.visitorId, visitor.id),
        gt(accessAttempts.createdAt, sql`now() - interval '1 hour'`),
      ),
    );
  if (tries >= TRIES_PER_HOUR) {
    return Response.json({ error: "Too many tries. Try again in an hour." }, { status: 429 });
  }
  await db.insert(accessAttempts).values({ visitorId: visitor.id });

  if (!checkCode(parsed.data.code, "access")) return Response.json({ ok: false });

  const jar = await cookies();
  jar.set(ACCESS_COOKIE, hashCode(process.env.ACCESS_CODE!), codeCookieOptions);
  await db.update(visitors).set({ hasAccess: true }).where(eq(visitors.id, visitor.id));
  return Response.json({ ok: true });
}
