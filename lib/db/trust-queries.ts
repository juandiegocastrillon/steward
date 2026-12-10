// Reads for Trust analytics. Unlike lib/db/queries.ts these may read `ground_truth`,
// but only once the world is revealed (Skip 90 days has run).

import { and, asc, eq } from "drizzle-orm";
import { db } from "./client";
import { agentRuns, experiments, groundTruth, recommendations } from "./schema";

export async function auditRows(worldId: string) {
  const rows = await db
    .select({
      rec: recommendations,
      experimentName: experiments.name,
      primaryMetric: experiments.primaryMetric,
      tags: experiments.tags,
      steps: agentRuns.steps,
    })
    .from(recommendations)
    .innerJoin(experiments, and(eq(experiments.worldId, recommendations.worldId), eq(experiments.id, recommendations.experimentId)))
    .innerJoin(agentRuns, eq(agentRuns.id, recommendations.runId))
    .where(eq(recommendations.worldId, worldId))
    .orderBy(asc(experiments.name), asc(recommendations.id));
  return rows.map((r) => ({ ...r.rec, experimentName: r.experimentName, primaryMetric: r.primaryMetric, tags: (r.tags as string[]) ?? [], steps: (r.steps as string[]) ?? [] }));
}
export type AuditRow = Awaited<ReturnType<typeof auditRows>>[number];

// Which call held up for each live experiment. Reads the planted truth, so it
// returns nothing until the world is revealed (Skip 90 days has run).
export async function liveTruth(worldId: string, revealed: boolean): Promise<Map<string, string>> {
  if (!revealed) return new Map();
  const rows = await db
    .select({ id: groundTruth.experimentId, correctCall: groundTruth.correctCall })
    .from(groundTruth)
    .where(eq(groundTruth.worldId, worldId));
  return new Map(rows.map((r) => [r.id, r.correctCall]));
}

// The live experiments' kinds (tags) and mode, for the record by kind of experiment.
export async function liveKinds(worldId: string) {
  const rows = await db
    .select({ id: experiments.id, name: experiments.name, tags: experiments.tags, mode: experiments.mode })
    .from(experiments)
    .where(eq(experiments.worldId, worldId))
    .orderBy(asc(experiments.name));
  return rows.map((r) => ({ ...r, tags: (r.tags as string[]) ?? [] }));
}
