// The simulator's database actions, behind the /api/sim/* routes. Each runs in one
// transaction that first locks the visitor's `worlds` row, so two quick clicks
// can't write the same day twice.

import { and, asc, eq, inArray, lte, max, sql } from "drizzle-orm";
import { db } from "../db/client";
import {
  dailyMetrics,
  experiments,
  flags,
  groundTruth,
  recommendations,
  scenarioEvents,
  tickets,
  worlds,
} from "../db/schema";
import { ensureWorld, seedWorld, type Tx } from "../db/seed";
import { statusForDecisionDay, type Settings } from "../experiments";
import { dateToDay, dayToDate } from "./clock";
import { generateDay } from "./generate";
import { EVENT_DEFAULTS, isCorrectCall, type EventKind, type ScenarioEvent } from "./scenario";

export class SimError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// The 90 days after the last decision date that Skip 90 days jumps over.
export const OUTCOME_DAYS = 90;

export type WorldState = {
  day: number;
  simDate: string;
  lastDecisionDay: number;
  revealed: boolean; // Skip 90 days has run: outcomes and scores may be shown
};

const SERVING = ["running", "ready_for_review"];

async function lock(tx: Tx, worldId: string) {
  const lastDecision = tx
    .select({ d: max(experiments.decisionDate) })
    .from(experiments)
    .where(eq(experiments.worldId, worldId));
  const [w] = await tx
    .select({ simDate: worlds.simDate, last: sql<string | null>`(${lastDecision})` })
    .from(worlds)
    .where(eq(worlds.id, worldId))
    .for("update", { of: worlds });
  if (!w) throw new SimError(404, "This world doesn't exist yet. Reload the page.");
  const day = dateToDay(w.simDate);
  const lastDecisionDay = w.last ? dateToDay(w.last) : day;
  return {
    day,
    simDate: w.simDate,
    lastDecisionDay,
    revealed: day >= lastDecisionDay + OUTCOME_DAYS,
  } satisfies WorldState;
}

async function loadEvents(tx: Tx, worldId: string): Promise<ScenarioEvent[]> {
  const rows = await tx
    .select()
    .from(scenarioEvents)
    .where(eq(scenarioEvents.worldId, worldId))
    .orderBy(asc(scenarioEvents.id));
  return rows.map((r) => ({
    dayOffset: r.dayOffset,
    kind: r.kind as EventKind,
    experimentId: r.experimentId ?? "",
    payload: r.payload as Record<string, unknown>,
  }));
}

async function servingIds(tx: Tx, worldId: string) {
  const rows = await tx
    .select({ id: experiments.id })
    .from(experiments)
    .where(and(eq(experiments.worldId, worldId), inArray(experiments.status, SERVING)))
    .orderBy(asc(experiments.id));
  return rows.map((r) => r.id);
}

// Generates and inserts days `from` to `to` (inclusive).
async function insertDays(tx: Tx, worldId: string, from: number, to: number) {
  const ids = await servingIds(tx, worldId);
  const events = await loadEvents(tx, worldId);
  const metricRows = [];
  const ticketRows = [];
  for (let day = from; day <= to; day++) {
    const rows = generateDay(day, ids, events);
    metricRows.push(...rows.metrics.map((r) => ({ ...r, worldId })));
    ticketRows.push(...rows.tickets.map((r) => ({ ...r, worldId })));
  }
  for (let i = 0; i < metricRows.length; i += 1000) {
    await tx.insert(dailyMetrics).values(metricRows.slice(i, i + 1000));
  }
  for (let i = 0; i < ticketRows.length; i += 1000) {
    await tx.insert(tickets).values(ticketRows.slice(i, i + 1000));
  }
}

// Marks events applied and experiments ready for review once their day arrives.
async function catchUp(tx: Tx, worldId: string, day: number) {
  await tx
    .update(scenarioEvents)
    .set({ applied: true })
    .where(
      and(
        eq(scenarioEvents.worldId, worldId),
        lte(scenarioEvents.dayOffset, day),
        eq(scenarioEvents.applied, false),
      ),
    );
  await tx
    .update(experiments)
    .set({ status: "ready_for_review" })
    .where(
      and(
        eq(experiments.worldId, worldId),
        eq(experiments.status, "running"),
        lte(experiments.decisionDate, dayToDate(day)),
      ),
    );
}

async function setDay(tx: Tx, worldId: string, day: number) {
  await tx
    .update(worlds)
    .set({ simDate: dayToDate(day), updatedAt: sql`now()` })
    .where(eq(worlds.id, worldId));
}

export async function getWorldState(worldId: string): Promise<WorldState> {
  await ensureWorld(worldId);
  return db.transaction((tx) => lock(tx, worldId));
}

// Advance a day.
export async function advance(worldId: string): Promise<WorldState> {
  await ensureWorld(worldId);
  const state = await db.transaction(async (tx) => {
    const s = await lock(tx, worldId);
    if (s.revealed) throw new SimError(409, "The 90 days have passed. Reset to play again.");
    const next = s.day + 1;
    await insertDays(tx, worldId, next, next);
    await catchUp(tx, worldId, next);
    await setDay(tx, worldId, next);
    return { ...s, day: next, simDate: dayToDate(next) };
  });
  await afterAdvance(worldId);
  return state;
}

// Step 6 runs Monitor here on Auto-mode experiments (access code only).
async function afterAdvance(worldId: string) {
  void worldId;
}

// Inject event: in force from today until Reset. Today's rows are regenerated so
// the shock shows at once.
export async function inject(worldId: string, kind: EventKind, experimentId: string) {
  await ensureWorld(worldId);
  return db.transaction(async (tx) => {
    const s = await lock(tx, worldId);
    if (s.revealed) throw new SimError(409, "The 90 days have passed. Reset to play again.");
    const [exp] = await tx
      .select({ id: experiments.id })
      .from(experiments)
      .where(and(eq(experiments.worldId, worldId), eq(experiments.id, experimentId)));
    if (!exp) throw new SimError(404, `No experiment "${experimentId}"`);

    await tx.insert(scenarioEvents).values({
      worldId,
      dayOffset: s.day,
      kind,
      experimentId,
      payload: { ...EVENT_DEFAULTS[kind], injected: true },
      applied: true,
    });
    const today = dayToDate(s.day);
    await tx
      .delete(dailyMetrics)
      .where(and(eq(dailyMetrics.worldId, worldId), eq(dailyMetrics.date, today)));
    await tx.delete(tickets).where(and(eq(tickets.worldId, worldId), eq(tickets.date, today)));
    await insertDays(tx, worldId, s.day, s.day);
    return s;
  });
}

// Skip 90 days: generate any days still missing up to the last decision date (so
// "ship if p<0.05 on decision day" has data), jump the clock 90 days past it
// without generating the days between, and score every recommendation.
export async function skip90(worldId: string): Promise<WorldState> {
  await ensureWorld(worldId);
  return db.transaction(async (tx) => {
    const s = await lock(tx, worldId);
    if (s.revealed) return s;
    if (s.day < s.lastDecisionDay) await insertDays(tx, worldId, s.day + 1, s.lastDecisionDay);
    const end = s.lastDecisionDay + OUTCOME_DAYS;
    await catchUp(tx, worldId, end);
    await setDay(tx, worldId, end);

    const recs = await tx
      .select({
        id: recommendations.id,
        decision: recommendations.decision,
        segment: recommendations.segment,
        correctCall: groundTruth.correctCall,
      })
      .from(recommendations)
      .innerJoin(
        groundTruth,
        and(
          eq(groundTruth.worldId, recommendations.worldId),
          eq(groundTruth.experimentId, recommendations.experimentId),
        ),
      )
      .where(eq(recommendations.worldId, worldId));
    for (const r of recs) {
      const score = isCorrectCall(r.correctCall, r.decision, r.segment) ? "correct" : "wrong";
      await tx.update(recommendations).set({ score }).where(eq(recommendations.id, r.id));
    }
    return { ...s, day: end, simDate: dayToDate(end), revealed: true };
  });
}

// Reset: delete this world's rows and seed it again. agent_runs and spend_ledger
// hang off the visitor, so cost history stays.
export async function reset(worldId: string): Promise<WorldState> {
  await ensureWorld(worldId);
  return db.transaction(async (tx) => {
    await lock(tx, worldId);
    await seedWorld(tx, worldId);
    return lock(tx, worldId);
  });
}

// Saves the Setup form. Runs under the world lock so it can't race Advance, which
// also moves experiments to ready for review.
export async function updateSettings(worldId: string, experimentId: string, s: Settings) {
  await ensureWorld(worldId);
  return db.transaction(async (tx) => {
    const state = await lock(tx, worldId);
    if (state.revealed) throw new SimError(409, "The 90 days have passed. Reset to change settings.");
    const [exp] = await tx
      .select({ status: experiments.status })
      .from(experiments)
      .where(and(eq(experiments.worldId, worldId), eq(experiments.id, experimentId)));
    if (!exp) throw new SimError(404, `No experiment "${experimentId}"`);
    const [flag] = await tx
      .select({ key: flags.key })
      .from(flags)
      .where(and(eq(flags.worldId, worldId), eq(flags.key, s.flag_key)));
    if (!flag) throw new SimError(400, `No flag "${s.flag_key}"`);

    const status = statusForDecisionDay(exp.status, s.decision_day, state.day);
    await tx
      .update(experiments)
      .set({
        mode: s.mode,
        autoPermissions: s.auto_permissions,
        autoConfidenceThreshold: s.auto_confidence_threshold,
        guardrails: s.guardrails,
        baselineRate: s.baseline_rate,
        targetRate: s.target_rate,
        decisionDate: dayToDate(s.decision_day),
        flagKey: s.flag_key,
        contextForClaude: s.context_for_claude,
        status,
      })
      .where(and(eq(experiments.worldId, worldId), eq(experiments.id, experimentId)));
    await tx.update(worlds).set({ updatedAt: sql`now()` }).where(eq(worlds.id, worldId));
    return { status };
  });
}
