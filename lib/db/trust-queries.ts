// Reads for Trust analytics. Unlike lib/db/queries.ts these may read `ground_truth`,
// but only once the world is revealed (Skip 90 days has run).

import { and, asc, eq } from "drizzle-orm";
import { isCorrectCall } from "../sim/scenario";
import { db } from "./client";
import { resultsSummary } from "./queries";
import { agentRuns, experiments, groundTruth, recommendations } from "./schema";

export async function auditRows(worldId: string) {
  const rows = await db
    .select({
      rec: recommendations,
      experimentName: experiments.name,
      primaryMetric: experiments.primaryMetric,
      steps: agentRuns.steps,
    })
    .from(recommendations)
    .innerJoin(experiments, and(eq(experiments.worldId, recommendations.worldId), eq(experiments.id, recommendations.experimentId)))
    .innerJoin(agentRuns, eq(agentRuns.id, recommendations.runId))
    .where(eq(recommendations.worldId, worldId))
    .orderBy(asc(experiments.name), asc(recommendations.id));
  return rows.map((r) => ({ ...r.rec, experimentName: r.experimentName, primaryMetric: r.primaryMetric, steps: (r.steps as string[]) ?? [] }));
}
export type AuditRow = Awaited<ReturnType<typeof auditRows>>[number];

// Claude against "ship if p<0.05" on each live experiment's decision-day data.
// Needs the planted truth, so only call it once the world is revealed.
export async function liveComparison(worldId: string, revealed: boolean) {
  if (!revealed) return null;
  const [exps, truths, recs] = await Promise.all([
    db.select({ id: experiments.id, name: experiments.name }).from(experiments).where(eq(experiments.worldId, worldId)).orderBy(asc(experiments.name)),
    db.select({ id: groundTruth.experimentId, correctCall: groundTruth.correctCall }).from(groundTruth).where(eq(groundTruth.worldId, worldId)),
    db
      .select({ experimentId: recommendations.experimentId, decision: recommendations.decision, segment: recommendations.segment, score: recommendations.score })
      .from(recommendations)
      .where(eq(recommendations.worldId, worldId)),
  ]);
  return Promise.all(
    exps.map(async (e) => {
      const s = await resultsSummary(worldId, e.id); // daily rows stop at the decision date
      const p05 = s.pValue < 0.05 && s.lift > 0 ? "launch" : "kill";
      const correctCall = truths.find((t) => t.id === e.id)?.correctCall ?? "";
      const claude = recs.find((r) => r.experimentId === e.id && r.score !== "not_scored") ?? null;
      return {
        id: e.id,
        name: e.name,
        pValue: s.pValue,
        p05,
        p05Right: isCorrectCall(correctCall, p05),
        claude,
        claudeRight: claude?.score === "correct",
        correctCall,
      };
    }),
  );
}
