import { z } from "zod";
import { simRoute } from "@/lib/sim/route";
import { EVENT_KINDS } from "@/lib/sim/scenario";
import { inject, SimError } from "@/lib/sim/world";

const body = z.object({ kind: z.enum(EVENT_KINDS), experiment_id: z.string().max(100) });

// Inject event {kind, experiment_id}: a canned shock in force from today.
export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  return simRoute((worldId) => {
    const parsed = body.safeParse(json);
    if (!parsed.success) {
      throw new SimError(400, `Send {kind, experiment_id}; kind is one of ${EVENT_KINDS.join(", ")}`);
    }
    return inject(worldId, parsed.data.kind, parsed.data.experiment_id);
  });
}
