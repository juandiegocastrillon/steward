import { z } from "zod";
import { simRoute } from "@/lib/sim/route";
import { respond, SimError } from "@/lib/sim/world";

const body = z.object({
  response: z.enum(["agree", "override"]),
  reason: z.string().trim().max(1000).optional(),
});

// Agree (applies the call to the flag) or Override {response, reason} on one recommendation.
export async function PATCH(request: Request, ctx: RouteContext<"/api/recommendations/[id]">) {
  const { id } = await ctx.params;
  const json = await request.json().catch(() => null);
  return simRoute((worldId) => {
    const parsed = body.safeParse(json);
    const recId = Number(id);
    if (!parsed.success || !Number.isInteger(recId)) throw new SimError(400, "Send {response: agree | override, reason?}");
    return respond(worldId, recId, parsed.data.response, parsed.data.reason || null);
  });
}
