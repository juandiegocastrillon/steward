import { simRoute } from "@/lib/sim/route";
import { advance } from "@/lib/sim/world";

// Advance a day.
export async function POST() {
  return simRoute(advance);
}
