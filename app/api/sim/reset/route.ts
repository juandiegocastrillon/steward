import { simRoute } from "@/lib/sim/route";
import { reset } from "@/lib/sim/world";

// Reset the world to its seeded start.
export async function POST() {
  return simRoute(reset);
}
