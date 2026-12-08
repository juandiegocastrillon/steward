// `pnpm sim:check`: runs every simulator action on the demo world against the
// database, times Advance, and checks that Reset rebuilds identical rows.

import { createHash } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { db } from "../lib/db/client";
import { dailyMetrics, experiments, scenarioEvents, tickets, worlds } from "../lib/db/schema";
import { DEMO_VISITOR_ID as id } from "../lib/db/seed";
import { advance, inject, reset, skip90, SimError } from "../lib/sim/world";

async function worldHash() {
  const rows = {
    world: await db.select({ d: worlds.simDate, v: worlds.seedVersion }).from(worlds).where(eq(worlds.id, id)),
    experiments: await db
      .select({ id: experiments.id, status: experiments.status })
      .from(experiments)
      .where(eq(experiments.worldId, id))
      .orderBy(asc(experiments.id)),
    metrics: await db
      .select()
      .from(dailyMetrics)
      .where(eq(dailyMetrics.worldId, id))
      .orderBy(asc(dailyMetrics.date), asc(dailyMetrics.experimentId), asc(dailyMetrics.arm), asc(dailyMetrics.segment)),
    tickets: await db
      .select({ d: tickets.date, e: tickets.experimentId, c: tickets.category, n: tickets.count, s: tickets.sampleText })
      .from(tickets)
      .where(eq(tickets.worldId, id))
      .orderBy(asc(tickets.date), asc(tickets.experimentId), asc(tickets.category)),
    events: await db
      .select({ d: scenarioEvents.dayOffset, k: scenarioEvents.kind, a: scenarioEvents.applied })
      .from(scenarioEvents)
      .where(eq(scenarioEvents.worldId, id))
      .orderBy(asc(scenarioEvents.dayOffset), asc(scenarioEvents.kind)),
  };
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 16);
}

async function main() {
  await reset(id);
  const fresh = await worldHash();

  for (let i = 0; i < 3; i++) {
    const t = performance.now();
    const s = await advance(id);
    console.log(`advance → day ${s.day}: ${Math.round(performance.now() - t)} ms`);
  }
  await inject(id, "segment_traffic_drop", "dark-mode");
  console.log("inject ok");
  let t = performance.now();
  const s = await skip90(id);
  console.log(`skip90 → day ${s.day}: ${Math.round(performance.now() - t)} ms`);
  try {
    await advance(id);
    console.log("FAIL: advance after skip90 should be refused");
  } catch (e) {
    console.log(e instanceof SimError ? `advance after skip90 refused (${e.status})` : e);
  }

  t = performance.now();
  await reset(id);
  console.log(`reset: ${Math.round(performance.now() - t)} ms`);
  const again = await worldHash();
  console.log(fresh === again ? `reset identical (${again})` : `FAIL: reset differs ${fresh} vs ${again}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
