import { settingsSchema } from "@/lib/experiments";
import { simRoute } from "@/lib/sim/route";
import { SimError, updateSettings } from "@/lib/sim/world";

// Save the Setup form for one experiment in the visitor's world.
export async function PATCH(request: Request, ctx: RouteContext<"/api/experiments/[id]">) {
  const { id } = await ctx.params;
  const json = await request.json().catch(() => null);
  return simRoute((worldId) => {
    const parsed = settingsSchema.safeParse(json);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new SimError(400, `Invalid settings: ${issue.path.join(".") || "body"}: ${issue.message}`);
    }
    return updateSettings(worldId, id, parsed.data);
  });
}
