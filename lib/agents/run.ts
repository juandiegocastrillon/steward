// The scripted agents' runs. Each looks up its script for the experiment and the
// simulated day, writes an `agent_runs` row with the steps the side panel replays,
// and writes its alerts or recommendation. Callers hold the world lock (lib/sim/world.ts).

import { and, eq, inArray, lte, sql } from "drizzle-orm";
import {
  agentRuns,
  alerts,
  experiments,
  flags,
  recommendations,
  scenarioEvents,
  workspaceRules,
} from "../db/schema";
import type { Tx } from "../db/seed";
import { readAutoPermissions } from "../experiments";
import { decisionFor } from "../mock/decisions";
import { eventTemplate, MONITOR_SCRIPT } from "../mock/monitor";
import type { Checks, MonitorEntry } from "../mock/types";
import { dateToDay, dayToDate } from "../sim/clock";
import type { EventKind } from "../sim/scenario";
import { effectOf, mayAct, ruleChecks, type ActContext, type Call } from "./act";

export type RunResult = { runId: string; agent: "monitor" | "decision"; experimentId: string; steps: string[] };

const SERVING = ["running", "ready_for_review"];

// Monitor on one experiment, or on every one still serving traffic. An alert is
// raised once: its evidence `key` names the script entry or injected event.
export async function runMonitor(tx: Tx, worldId: string, day: number, experimentId?: string): Promise<RunResult[]> {
  const exps = await tx
    .select({ id: experiments.id, name: experiments.name, flagKey: experiments.flagKey, status: experiments.status })
    .from(experiments)
    .where(
      and(
        eq(experiments.worldId, worldId),
        experimentId ? eq(experiments.id, experimentId) : inArray(experiments.status, SERVING),
      ),
    );
  if (!exps.length) return [];
  const [events, raised] = await Promise.all([
    tx
      .select({ id: scenarioEvents.id, kind: scenarioEvents.kind, experimentId: scenarioEvents.experimentId, day: scenarioEvents.dayOffset, payload: scenarioEvents.payload })
      .from(scenarioEvents)
      .where(and(eq(scenarioEvents.worldId, worldId), lte(scenarioEvents.dayOffset, day))),
    tx
      .select({ key: sql<string>`${alerts.evidence}->>'key'` })
      .from(alerts)
      .where(eq(alerts.worldId, worldId)),
  ]);
  const done = new Set(raised.map((r) => r.key));

  const results: RunResult[] = [];
  const alertRows: (typeof alerts.$inferInsert)[] = [];
  for (const e of exps) {
    const due: (MonitorEntry & { key: string })[] = [];
    for (const s of MONITOR_SCRIPT[e.id] ?? []) {
      if (s.day === day) due.push({ ...s, key: `script:${e.id}:${s.day}` });
    }
    // An injected shock alerts on the day it starts or the day after.
    for (const ev of events) {
      if (ev.experimentId !== e.id || !(ev.payload as { injected?: boolean }).injected) continue;
      if (ev.day < day - 1) continue;
      due.push({ ...eventTemplate(ev.kind as EventKind, e.name, e.flagKey, ev.day), day, key: `event:${ev.id}` });
    }
    const fresh = due.filter((d) => !done.has(d.key));
    const steps = fresh.length
      ? fresh.flatMap((d) => d.steps)
      : [
          `Read flag ${e.flagKey}: 50% treatment`,
          `Recomputed the primary metric for day ${day} from raw daily rows`,
          "Checked guardrails: support tickets and p95 latency",
          "No issues",
        ];
    const [run] = await tx
      .insert(agentRuns)
      .values({ worldId, agent: "monitor", experimentId: e.id, simDay: day, steps })
      .returning({ id: agentRuns.id });
    for (const d of fresh) {
      done.add(d.key);
      alertRows.push({
        worldId,
        runId: run.id,
        experimentId: e.id,
        severity: d.severity,
        metric: d.metric,
        summary: d.summary,
        evidence: { key: d.key, day, lines: d.evidence },
      });
    }
    results.push({ runId: run.id, agent: "monitor", experimentId: e.id, steps });
  }
  if (alertRows.length) await tx.insert(alerts).values(alertRows);
  return results;
}

async function loadContext(tx: Tx, worldId: string, experimentId: string, today: number) {
  const [e] = await tx
    .select()
    .from(experiments)
    .where(and(eq(experiments.worldId, worldId), eq(experiments.id, experimentId)));
  if (!e) return null;
  const rules = await tx.select().from(workspaceRules).where(eq(workspaceRules.worldId, worldId));
  const ctx: ActContext = {
    mode: e.mode,
    autoPermissions: readAutoPermissions(e.autoPermissions),
    threshold: e.autoConfidenceThreshold,
    tags: (e.tags as string[]) ?? [],
    rules: rules.map((r) => ({ id: r.id, text: r.text, kind: r.kind, appliesTo: (r.appliesTo as string[]) ?? [] })),
    status: e.status,
    decisionDay: dateToDay(e.decisionDate),
    today,
  };
  return { exp: e, ctx };
}

// Applies a call to the simulated flag and the experiment's status. `by` is
// "Claude" for Auto mode, or the person who agreed.
export async function applyCall(tx: Tx, worldId: string, experimentId: string, call: Call, today: number, by: string) {
  const loaded = await loadContext(tx, worldId, experimentId, today);
  if (!loaded) return false;
  const { exp, ctx } = loaded;
  if (!SERVING.includes(exp.status)) return false;
  const max = by === "Claude" ? ctx.autoPermissions.max_launch_pct : 100;
  const effect = effectOf(ctx, call, max);
  if (!effect) return false;
  await tx
    .update(experiments)
    .set({
      status: effect.status,
      ...(effect.decisionDay !== undefined ? { decisionDate: dayToDate(effect.decisionDay) } : {}),
    })
    .where(and(eq(experiments.worldId, worldId), eq(experiments.id, experimentId)));
  if (effect.rolloutPct !== undefined) {
    await tx
      .update(flags)
      .set({ rolloutPct: effect.rolloutPct, variants: effect.variants ?? [], updatedBy: by, updatedAt: sql`now()` })
      .where(and(eq(flags.worldId, worldId), eq(flags.key, exp.flagKey)));
  }
  return true;
}

export type DecisionResult = RunResult & { recommendationId: number; acted: boolean; reason: string | null };

// The decision agent on one experiment: writes the run and the recommendation,
// then applies the call itself only when lib/agents/act.ts allows it.
export async function runDecision(tx: Tx, worldId: string, day: number, experimentId: string): Promise<DecisionResult | null> {
  const script = decisionFor(experimentId, day);
  const loaded = await loadContext(tx, worldId, experimentId, day);
  if (!script || !loaded) return null;
  const { exp, ctx } = loaded;
  const call: Call = { decision: script.decision, confidence: script.confidence, segment: script.segment };
  const checks: Checks = { ...script.checks, rules: [...ruleChecks(ctx, call, exp.whoToAsk), ...script.checks.rules] };
  const verdict = mayAct(ctx, call);
  const steps = [
    ...script.steps,
    verdict.ok ? `Applied it to flag ${exp.flagKey} (Auto mode)` : `Not applied: ${verdict.reason}${exp.whoToAsk ? ` Asked ${exp.whoToAsk}.` : ""}`,
  ];

  const [run] = await tx
    .insert(agentRuns)
    .values({ worldId, agent: "decision", experimentId, simDay: day, steps })
    .returning({ id: agentRuns.id });
  const acted = verdict.ok ? await applyCall(tx, worldId, experimentId, call, day, "Claude") : false;
  const [rec] = await tx
    .insert(recommendations)
    .values({
      worldId,
      runId: run.id,
      experimentId,
      simDay: day,
      decision: script.decision,
      segment: script.segment,
      tweak: script.tweak,
      predictedRate90d: script.predicted_rate_90d,
      predictedLow: script.predicted_low,
      predictedHigh: script.predicted_high,
      confidence: script.confidence,
      checks,
      rationale: script.rationale,
      evidence: script.evidence,
      risks: script.risks,
      whatWouldChangeMyMind: script.what_would_change_my_mind,
      acted,
    })
    .returning({ id: recommendations.id });
  return {
    runId: run.id,
    agent: "decision",
    experimentId,
    steps,
    recommendationId: rec.id,
    acted,
    reason: verdict.ok ? null : verdict.reason,
  };
}
