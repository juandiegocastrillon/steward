import { simRoute } from "@/lib/sim/route";
import { skip90 } from "@/lib/sim/world";

// Skip 90 days and score the Audit.
export async function POST() {
  return simRoute(skip90);
}
