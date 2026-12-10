import { z } from "zod";
import { simRoute } from "@/lib/sim/route";
import { askMonitor, SimError } from "@/lib/sim/world";

const body = z.object({ experiment_id: z.string().max(100).optional() });

// Ask Claude now: the scripted Monitor on one experiment {experiment_id}, or on all.
export async function POST(request: Request) {
  const json = await request.json().catch(() => ({}));
  return simRoute((worldId) => {
    const parsed = body.safeParse(json ?? {});
    if (!parsed.success) throw new SimError(400, "Send {experiment_id?}");
    return askMonitor(worldId, parsed.data.experiment_id);
  });
}
