import { cookies } from "next/headers";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth/server";
import { db } from "@/lib/db/client";
import { visitors } from "@/lib/db/schema";
import { hasAccess, isAdmin } from "@/lib/access";

export type Visitor = {
  id: string;
  name: string;
  hasAccess: boolean;
  isAdmin: boolean;
};

// The signed-in visitor, or null. Upserts the `visitors` row on every call, so
// it exists from the first server read and `last_seen` stays current. Cached per
// request, so the sidebar, Simulator bar and page share one lookup.
export const getVisitor = cache(async function getVisitor(): Promise<Visitor | null> {
  const { data: session } = await auth.getSession();
  const user = session?.user;
  if (!user) return null;

  const jar = await cookies();
  const access = hasAccess(jar);
  const admin = isAdmin(jar);

  const [row] = await db
    .insert(visitors)
    .values({ authUserId: user.id, hasAccess: access, isAdmin: admin })
    .onConflictDoUpdate({
      target: visitors.authUserId,
      set: { hasAccess: access, isAdmin: admin, lastSeen: sql`now()` },
    })
    .returning({ id: visitors.id });

  return { id: row.id, name: user.name || "GitHub user", hasAccess: access, isAdmin: admin };
});
