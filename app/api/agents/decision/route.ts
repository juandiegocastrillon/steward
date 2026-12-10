import { z } from "zod";
import { simRoute } from "@/lib/sim/route";
import { askDecision, SimError } from "@/lib/sim/world";

const body = z.object({ experiment_id: z.string().max(100) });

// Ask Claude now: the scripted decision agent on one experiment {experiment_id},
// then acting, which applies the call only within Auto mode's limits.
export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  return simRoute((worldId) => {
    const parsed = body.safeParse(json);
    if (!parsed.success) throw new SimError(400, "Send {experiment_id}");
    return askDecision(worldId, parsed.data.experiment_id);
  });
}
