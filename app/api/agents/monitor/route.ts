import { requireAccess } from "@/lib/agents/guard";

export async function POST() {
  const guard = await requireAccess();
  if (!guard.ok) return guard.response;
  return Response.json({ error: "not built yet" }, { status: 501 });
}
