import { getVisitor } from "@/lib/visitor";
import { SimError } from "./world";

// Shared shell for the /api/sim/* routes: signed in only, world id = visitor id.
export async function simRoute(action: (worldId: string) => Promise<unknown>): Promise<Response> {
  const visitor = await getVisitor();
  if (!visitor) return Response.json({ error: "Sign in with GitHub" }, { status: 401 });
  try {
    return Response.json(await action(visitor.id));
  } catch (e) {
    if (e instanceof SimError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
