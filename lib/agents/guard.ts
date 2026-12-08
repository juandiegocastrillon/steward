import { getVisitor, type Visitor } from "@/lib/visitor";

// First version of the agent guard. Step 5 adds the kill switch, budgets,
// rate limits and the world lock after these two checks.
export async function requireAccess(): Promise<
  { ok: true; visitor: Visitor } | { ok: false; response: Response }
> {
  const visitor = await getVisitor();
  if (!visitor) {
    return { ok: false, response: Response.json({ error: "Sign in with GitHub" }, { status: 401 }) };
  }
  if (!visitor.hasAccess) {
    return {
      ok: false,
      response: Response.json({ error: "Agent runs need the access code" }, { status: 403 }),
    };
  }
  return { ok: true, visitor };
}
