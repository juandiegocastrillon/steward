// World-scoped reads for the screens. Every read is limited to one world and to
// dates up to its sim_date (no peeking at the future), and nothing here reads
// `ground_truth`.

import { and, asc, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { readAutoPermissions } from "../experiments";
import { dateToDay } from "../sim/clock";
import { cumulativeSeries, summarize, toMetricDays, type MetricDay, type Summary } from "../sim/series";
import { SEGMENTS, TICKET_CATEGORIES, type Segment } from "../sim/scenario";
import { db } from "./client";
import { agentRuns, alerts, dailyMetrics, experiments, flags, recommendations, tickets, workspaceRules } from "./schema";

// The world's current date, as a subquery, so each read caps itself in one round trip.
const today = (worldId: string) => sql<string>`(select sim_date from worlds where id = ${worldId})`;

export type ExperimentListItem = {
  id: string;
  name: string;
  status: string;
  mode: string;
  flagKey: string;
  primaryMetric: string;
  baselineRate: number | null;
  targetRate: number | null;
  treatmentRate: number;
  controlRate: number;
  startDay: number;
  decisionDay: number;
  lift: number;
  pValue: number;
  openAlerts: number;
};

export async function listExperiments(worldId: string): Promise<ExperimentListItem[]> {
  const [rows, totals, alertCounts] = await Promise.all([
    db
      .select()
      .from(experiments)
      .where(eq(experiments.worldId, worldId))
      .orderBy(asc(experiments.decisionDate), asc(experiments.name)),
    db
      .select({
        experimentId: dailyMetrics.experimentId,
        arm: dailyMetrics.arm,
        users: sql<number>`sum(${dailyMetrics.users})::int`,
        conversions: sql<number>`sum(${dailyMetrics.conversions})::int`,
      })
      .from(dailyMetrics)
      .where(
        and(
          eq(dailyMetrics.worldId, worldId),
          eq(dailyMetrics.segment, "all"),
          lte(dailyMetrics.date, today(worldId)),
        ),
      )
      .groupBy(dailyMetrics.experimentId, dailyMetrics.arm),
    db
      .select({ experimentId: alerts.experimentId, n: sql<number>`count(*)::int` })
      .from(alerts)
      .where(and(eq(alerts.worldId, worldId), eq(alerts.acknowledged, false)))
      .groupBy(alerts.experimentId),
  ]);

  return rows.map((e) => {
    const arm = (a: string) => {
      const t = totals.find((r) => r.experimentId === e.id && r.arm === a);
      return { users: t?.users ?? 0, conversions: t?.conversions ?? 0, revenue: 0, latencyP95: null };
    };
    const s = summarize([{ day: 0, date: "", control: arm("control"), treatment: arm("treatment") }]);
    return {
      id: e.id,
      name: e.name,
      status: e.status,
      mode: e.mode,
      flagKey: e.flagKey,
      primaryMetric: e.primaryMetric,
      baselineRate: e.baselineRate,
      targetRate: e.targetRate,
      treatmentRate: s.treatment.rate,
      controlRate: s.control.rate,
      startDay: dateToDay(e.startDate),
      decisionDay: dateToDay(e.decisionDate),
      lift: s.lift,
      pValue: s.pValue,
      openAlerts: alertCounts.find((a) => a.experimentId === e.id)?.n ?? 0,
    };
  });
}

export type ExperimentDetail = Awaited<ReturnType<typeof getExperiment>>;

// One experiment's settings and its simulated flag, or null.
export async function getExperiment(worldId: string, id: string) {
  const [e] = await db
    .select()
    .from(experiments)
    .where(and(eq(experiments.worldId, worldId), eq(experiments.id, id)));
  if (!e) return null;
  const [flag] = await db
    .select({ key: flags.key, rolloutPct: flags.rolloutPct, variants: flags.variants, updatedBy: flags.updatedBy })
    .from(flags)
    .where(and(eq(flags.worldId, worldId), eq(flags.key, e.flagKey)));
  return {
    id: e.id,
    name: e.name,
    hypothesis: e.hypothesis,
    primaryMetric: e.primaryMetric,
    baselineRate: e.baselineRate,
    targetRate: e.targetRate,
    guardrails: (e.guardrails as string[]) ?? [],
    flagKey: e.flagKey,
    mode: e.mode,
    autoPermissions: readAutoPermissions(e.autoPermissions),
    autoConfidenceThreshold: e.autoConfidenceThreshold,
    contextForClaude: e.contextForClaude,
    whoToAsk: e.whoToAsk,
    tags: (e.tags as string[]) ?? [],
    status: e.status,
    startDay: dateToDay(e.startDate),
    decisionDay: dateToDay(e.decisionDate),
    flag: flag
      ? { ...flag, variants: flag.variants as { key: string; weight: number }[] }
      : null,
  };
}

export async function listFlags(worldId: string) {
  return db
    .select({ key: flags.key, rolloutPct: flags.rolloutPct })
    .from(flags)
    .where(eq(flags.worldId, worldId))
    .orderBy(asc(flags.key));
}

// Per-day, per-arm rows for one experiment and segment ("all" by default).
export async function metricsByDay(
  worldId: string,
  experimentId: string,
  segment: Segment | "all" = "all",
): Promise<MetricDay[]> {
  const rows = await db
    .select({
      date: dailyMetrics.date,
      arm: dailyMetrics.arm,
      users: dailyMetrics.users,
      conversions: dailyMetrics.conversions,
      revenue: dailyMetrics.revenue,
      latencyP95: dailyMetrics.latencyP95,
    })
    .from(dailyMetrics)
    .where(
      and(
        eq(dailyMetrics.worldId, worldId),
        eq(dailyMetrics.experimentId, experimentId),
        eq(dailyMetrics.segment, segment),
        lte(dailyMetrics.date, today(worldId)),
      ),
    )
    .orderBy(asc(dailyMetrics.date));
  return toMetricDays(rows, dateToDay);
}

// Lift, 95% CI and p-value from day 0 to today, plus the sample-ratio check.
export async function resultsSummary(
  worldId: string,
  experimentId: string,
  segment: Segment | "all" = "all",
): Promise<Summary> {
  return summarize(await metricsByDay(worldId, experimentId, segment));
}

// The cumulative result as it stood at the end of each day.
export async function cumulativeLift(worldId: string, experimentId: string) {
  return cumulativeSeries(await metricsByDay(worldId, experimentId));
}

// The same summary for each workspace size.
export async function segmentSummary(worldId: string, experimentId: string) {
  const rows = await db
    .select({
      segment: dailyMetrics.segment,
      arm: dailyMetrics.arm,
      users: sql<number>`sum(${dailyMetrics.users})::int`,
      conversions: sql<number>`sum(${dailyMetrics.conversions})::int`,
      revenue: sql<string>`sum(${dailyMetrics.revenue})`,
    })
    .from(dailyMetrics)
    .where(
      and(
        eq(dailyMetrics.worldId, worldId),
        eq(dailyMetrics.experimentId, experimentId),
        inArray(dailyMetrics.segment, [...SEGMENTS]),
        lte(dailyMetrics.date, today(worldId)),
      ),
    )
    .groupBy(dailyMetrics.segment, dailyMetrics.arm);

  return SEGMENTS.map((segment) => {
    const arm = (a: string) => {
      const r = rows.find((x) => x.segment === segment && x.arm === a);
      return { users: r?.users ?? 0, conversions: r?.conversions ?? 0, revenue: Number(r?.revenue ?? 0), latencyP95: null };
    };
    return { segment, ...summarize([{ day: 0, date: "", control: arm("control"), treatment: arm("treatment") }]) };
  });
}

export type TicketDay = { day: number; date: string } & Record<string, number>;

// Ticket counts by day and category, and up to 3 recent sample texts per category.
export async function ticketsByDay(worldId: string, experimentId: string) {
  const rows = await db
    .select({
      date: tickets.date,
      category: tickets.category,
      count: tickets.count,
      sampleText: tickets.sampleText,
    })
    .from(tickets)
    .where(
      and(
        eq(tickets.worldId, worldId),
        eq(tickets.experimentId, experimentId),
        lte(tickets.date, today(worldId)),
      ),
    )
    .orderBy(asc(tickets.date));

  const days = new Map<string, TicketDay>();
  const samples: Record<string, string[]> = {};
  const totals: Record<string, number> = {};
  for (const r of rows) {
    let d = days.get(r.date);
    if (!d) {
      d = { day: dateToDay(r.date), date: r.date } as TicketDay;
      for (const c of TICKET_CATEGORIES) d[c] = 0;
      days.set(r.date, d);
    }
    d[r.category] = (d[r.category] ?? 0) + r.count;
    totals[r.category] = (totals[r.category] ?? 0) + r.count;
  }
  for (const r of [...rows].reverse()) {
    const list = (samples[r.category] ??= []);
    if (r.sampleText && list.length < 3 && !list.includes(r.sampleText)) list.push(r.sampleText);
  }
  return { days: [...days.values()], samples, totals };
}

export type Recommendation = typeof recommendations.$inferSelect;

export async function latestRecommendation(worldId: string, experimentId: string): Promise<Recommendation | null> {
  const [r] = await db
    .select()
    .from(recommendations)
    .where(and(eq(recommendations.worldId, worldId), eq(recommendations.experimentId, experimentId)))
    .orderBy(desc(recommendations.id))
    .limit(1);
  return r ?? null;
}

// The latest recommendation for each experiment, for the Home cards.
export async function latestRecommendations(worldId: string): Promise<Map<string, Recommendation>> {
  const rows = await db
    .selectDistinctOn([recommendations.experimentId])
    .from(recommendations)
    .where(eq(recommendations.worldId, worldId))
    .orderBy(recommendations.experimentId, desc(recommendations.id));
  return new Map(rows.map((r) => [r.experimentId, r]));
}

export type AlertEvidence = { key?: string; day?: number; lines?: string[] };

export async function openAlerts(worldId: string, experimentId?: string) {
  const rows = await db
    .select({
      id: alerts.id,
      experimentId: alerts.experimentId,
      severity: alerts.severity,
      metric: alerts.metric,
      summary: alerts.summary,
      evidence: alerts.evidence,
      createdAt: alerts.createdAt,
    })
    .from(alerts)
    .where(
      and(
        eq(alerts.worldId, worldId),
        eq(alerts.acknowledged, false),
        experimentId ? eq(alerts.experimentId, experimentId) : undefined,
      ),
    )
    .orderBy(desc(alerts.id))
    .limit(20);
  return rows.map((r) => ({ ...r, evidence: (r.evidence ?? {}) as AlertEvidence }));
}

// Scripted runs on one experiment, newest first, for the step panel.
export async function agentRunsFor(worldId: string, experimentId: string, limit = 12) {
  const rows = await db
    .select({ id: agentRuns.id, agent: agentRuns.agent, simDay: agentRuns.simDay, steps: agentRuns.steps, createdAt: agentRuns.createdAt })
    .from(agentRuns)
    .where(and(eq(agentRuns.worldId, worldId), eq(agentRuns.experimentId, experimentId)))
    .orderBy(desc(agentRuns.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r, steps: (r.steps as string[]) ?? [], createdAt: r.createdAt.toISOString() }));
}

export async function listWorkspaceRules(worldId: string) {
  const rows = await db
    .select()
    .from(workspaceRules)
    .where(eq(workspaceRules.worldId, worldId))
    .orderBy(asc(workspaceRules.id));
  return rows.map((r) => ({ id: r.id, text: r.text, kind: r.kind, appliesTo: (r.appliesTo as string[]) ?? [] }));
}
