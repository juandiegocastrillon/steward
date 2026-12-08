// `pnpm db:seed`: reset the fixed demo world, for local work and the step 8 eval
// script. Reads DATABASE_URL from .env.local.

import { sql } from "drizzle-orm";
import { db } from "../lib/db/client";
import { visitors } from "../lib/db/schema";
import { DEMO_VISITOR_ID } from "../lib/db/seed";
import { reset } from "../lib/sim/world";

async function main() {
  await db
    .insert(visitors)
    .values({ id: DEMO_VISITOR_ID })
    .onConflictDoUpdate({ target: visitors.id, set: { lastSeen: sql`now()` } });
  const state = await reset(DEMO_VISITOR_ID);
  console.log(`Demo world ${DEMO_VISITOR_ID} seeded: day ${state.day} (${state.simDate}).`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
