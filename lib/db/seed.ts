// Writing a fresh world to the database. The rows themselves come from
// lib/sim/build.ts, which is pure.

import { eq } from "drizzle-orm";
import { buildWorld } from "../sim/build";
import { db } from "./client";
import {
  dailyMetrics,
  experiments,
  flags,
  groundTruth,
  scenarioEvents,
  tickets,
  workspaceRules,
  worlds,
} from "./schema";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Inserts everything but the `worlds` row, which the caller has already written.
async function insertContents(tx: Tx, built: ReturnType<typeof buildWorld>) {
  await tx.insert(experiments).values(built.experiments);
  await tx.insert(flags).values(built.flags);
  await tx.insert(workspaceRules).values(built.workspaceRules);
  await tx.insert(groundTruth).values(built.groundTruth);
  if (built.scenarioEvents.length) await tx.insert(scenarioEvents).values(built.scenarioEvents);
  await tx.insert(dailyMetrics).values(built.dailyMetrics);
  if (built.tickets.length) await tx.insert(tickets).values(built.tickets);
}

// Deletes the world (its rows, agent runs included, go by cascade)
// and seeds it again. Runs inside the caller's transaction.
export async function seedWorld(tx: Tx, worldId: string) {
  await tx.delete(worlds).where(eq(worlds.id, worldId));
  const built = buildWorld(worldId);
  await tx.insert(worlds).values(built.world);
  await insertContents(tx, built);
}

// Creates the visitor's world on first use. Only the transaction that inserts the
// `worlds` row seeds it, so two first page loads at once don't double-seed.
export async function ensureWorld(visitorId: string) {
  const [existing] = await db.select({ id: worlds.id }).from(worlds).where(eq(worlds.id, visitorId));
  if (existing) return;
  await db.transaction(async (tx) => {
    const built = buildWorld(visitorId);
    const inserted = await tx
      .insert(worlds)
      .values(built.world)
      .onConflictDoNothing()
      .returning({ id: worlds.id });
    if (inserted.length) await insertContents(tx, built);
  });
}

// The fixed demo world `pnpm db:seed` resets, for local work and the eval script.
export const DEMO_VISITOR_ID = "00000000-0000-4000-8000-000000000001";
