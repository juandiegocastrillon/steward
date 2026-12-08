import { guardedRoute } from "@/lib/agents/route";

// Stub until step 7: the full guard runs and a no-op run settles to $0.
export async function POST() {
  return guardedRoute("review", null, async () => Response.json({ error: "not built yet" }, { status: 501 }));
}
