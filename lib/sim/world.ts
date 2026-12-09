// The simulator's database actions, behind the /api/sim/* routes. Each runs in one
// transaction that first locks the visitor's `worlds` row, so two quick clicks
// can't write the same day twice.

import { and, asc, eq, gte, inArray, lte, max, sql } from "drizzle-orm";
import { applyCall, runDecision, runMonitor } from "../agents/run";
import { db } from "../db/client";
import {
  dailyMetrics,
  experiments,
  flags,
  groundTruth,
  recommendations,
  scenarioEvents,
  tickets,
  workspaceRules,
  worlds,
} from "../db/schema";
import { ensureWorld, seedWorld, type Tx } from "../db/seed";
import { forcedAsk, statusForDecisionDay, type Settings } from "../experiments";
import { dateToDay, dayToDate } from "./clock";
import { generateDay } from "./generate";
import { EVENT_DEFAULTS, isCorrectCall, type EventKind, type MeasuredOutcome, type ScenarioEvent } from "./scenario";
import { measuredFor } from "../trust";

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
// Monitor runs on every experiment still serving traffic, and the decision agent
// on every experiment that reaches its decision date today. It applies its own
// call only in Auto mode, within limits (lib/agents/act.ts); otherwise it asks.
export async function advance(worldId: string): Promise<WorldState> {
  await ensureWorld(worldId);
  return db.transaction(async (tx) => {
    const s = await lock(tx, worldId);
    if (s.revealed) throw new SimError(409, "The 90 days have passed. Reset to play again.");
    const next = s.day + 1;
    await insertDays(tx, worldId, next, next);
    await catchUp(tx, worldId, next);
    await setDay(tx, worldId, next);
    await runMonitor(tx, worldId, next);
    const due = await tx
      .select({ id: experiments.id })
      .from(experiments)
      .where(
        and(
          eq(experiments.worldId, worldId),
          eq(experiments.decisionDate, dayToDate(next)),
          inArray(experiments.status, SERVING),
        ),
      )
      .orderBy(asc(experiments.id));
    for (const e of due) await runDecision(tx, worldId, next, e.id);
    return { ...s, day: next, simDate: dayToDate(next) };
  });
}

// Ask Claude now: Monitor on one experiment (or all), today.
export async function askMonitor(worldId: string, experimentId?: string) {
  await ensureWorld(worldId);
  return db.transaction(async (tx) => {
    const s = await lock(tx, worldId);
    if (s.revealed) throw new SimError(409, "The 90 days have passed. Reset to play again.");
    if (experimentId) await mustExist(tx, worldId, experimentId);
    return { runs: await runMonitor(tx, worldId, s.day, experimentId) };
  });
}

// Ask Claude now, or "Ready for a decision": the decision agent on one experiment, today.
export async function askDecision(worldId: string, experimentId: string) {
  await ensureWorld(worldId);
  return db.transaction(async (tx) => {
    const s = await lock(tx, worldId);
    if (s.revealed) throw new SimError(409, "The 90 days have passed. Reset to play again.");
    await mustExist(tx, worldId, experimentId);
    const run = await runDecision(tx, worldId, s.day, experimentId);
    if (!run) throw new SimError(409, "Claude has nothing to say about this experiment yet.");
    return { runs: [run] };
  });
}

// Agree applies Claude's call to the flag (as the person agreeing); Override records
// the reason and changes nothing. Either way the response is final.
export async function respond(
  worldId: string,
  recommendationId: number,
  response: "agree" | "override",
  reason: string | null,
) {
  await ensureWorld(worldId);
  return db.transaction(async (tx) => {
    const s = await lock(tx, worldId);
    const [rec] = await tx
      .select()
      .from(recommendations)
      .where(and(eq(recommendations.worldId, worldId), eq(recommendations.id, recommendationId)));
    if (!rec) throw new SimError(404, "No such recommendation.");
    if (rec.userResponse !== "pending") throw new SimError(409, "This call already has a response.");
    if (response === "override" && !reason) throw new SimError(400, "Say why you override.");
    const [exp] = await tx
      .select({ whoToAsk: experiments.whoToAsk })
      .from(experiments)
      .where(and(eq(experiments.worldId, worldId), eq(experiments.id, rec.experimentId)));
    let acted = rec.acted;
    if (response === "agree" && !rec.acted) {
      const call = { decision: rec.decision as never, confidence: rec.confidence, segment: rec.segment };
      acted = await applyCall(tx, worldId, rec.experimentId, call, s.day, exp?.whoToAsk || "You");
    }
    await tx
      .update(recommendations)
      .set({ userResponse: response, overrideReason: response === "override" ? reason : null, respondedAt: sql`now()`, acted })
      .where(eq(recommendations.id, rec.id));
    return { response, acted };
  });
}

async function mustExist(tx: Tx, worldId: string, experimentId: string) {
  const [exp] = await tx
    .select({ id: experiments.id })
    .from(experiments)
    .where(and(eq(experiments.worldId, worldId), eq(experiments.id, experimentId)));
  if (!exp) throw new SimError(404, `No experiment "${experimentId}"`);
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
    // Every experiment gets its decision-date call, as if Advance had got there.
    const open = await tx
      .select({ id: experiments.id, decisionDate: experiments.decisionDate })
      .from(experiments)
      .where(and(eq(experiments.worldId, worldId), inArray(experiments.status, SERVING)))
      .orderBy(asc(experiments.id));
    for (const e of open) {
      const decisionDay = dateToDay(e.decisionDate);
      const [made] = await tx
        .select({ id: recommendations.id })
        .from(recommendations)
        .where(
          and(
            eq(recommendations.worldId, worldId),
            eq(recommendations.experimentId, e.id),
            gte(recommendations.simDay, decisionDay),
          ),
        )
        .limit(1);
      if (!made) await runDecision(tx, worldId, Math.max(decisionDay, s.day), e.id);
    }
    const end = s.lastDecisionDay + OUTCOME_DAYS;
    await catchUp(tx, worldId, end);
    await setDay(tx, worldId, end);

    await scoreAll(tx, worldId);
    return { ...s, day: end, simDate: dayToDate(end), revealed: true };
  });
}

// Fills each call's measured 30- and 90-day rates (as if the call was followed),
// whether the 90-day rate fell inside the predicted interval, and scores each
// experiment's latest call against the planted truth. Earlier calls are not scored.
async function scoreAll(tx: Tx, worldId: string) {
  const recs = await tx
    .select({
      id: recommendations.id,
      experimentId: recommendations.experimentId,
      decision: recommendations.decision,
      segment: recommendations.segment,
      low: recommendations.predictedLow,
      high: recommendations.predictedHigh,
      correctCall: groundTruth.correctCall,
      outcome30d: groundTruth.outcome30d,
      outcome90d: groundTruth.outcome90d,
    })
    .from(recommendations)
    .innerJoin(
      groundTruth,
      and(
        eq(groundTruth.worldId, recommendations.worldId),
        eq(groundTruth.experimentId, recommendations.experimentId),
      ),
    )
    .where(eq(recommendations.worldId, worldId))
    .orderBy(asc(recommendations.id));
  const latest = new Map(recs.map((r) => [r.experimentId, r.id]));
  for (const r of recs) {
    const m30 = measuredFor(r.decision, r.outcome30d as Partial<MeasuredOutcome>);
    const m90 = measuredFor(r.decision, r.outcome90d as Partial<MeasuredOutcome>);
    const score =
      latest.get(r.experimentId) !== r.id
        ? "not_scored"
        : isCorrectCall(r.correctCall, r.decision, r.segment)
          ? "correct"
          : "wrong";
    await tx
      .update(recommendations)
      .set({
        score,
        measuredRate30d: m30,
        measuredRate90d: m90,
        // Rates are rounded to 0.1 pt on screen, so compare at that precision.
        withinInterval: m90 === null ? null : m90 >= r.low - 5e-4 && m90 <= r.high + 5e-4,
      })
      .where(eq(recommendations.id, r.id));
  }
}

// Reset: delete this world's rows (agent runs included) and seed it again.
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
      .select({ status: experiments.status, tags: experiments.tags })
      .from(experiments)
      .where(and(eq(experiments.worldId, worldId), eq(experiments.id, experimentId)));
    if (!exp) throw new SimError(404, `No experiment "${experimentId}"`);
    if (s.mode === "auto") {
      const rules = await tx.select().from(workspaceRules).where(eq(workspaceRules.worldId, worldId));
      const rule = forcedAsk(
        rules.map((r) => ({ ...r, appliesTo: (r.appliesTo as string[]) ?? [] })),
        (exp.tags as string[]) ?? [],
      );
      if (rule) throw new SimError(400, `Auto mode isn't allowed here. Workspace rule: ${rule.text}.`);
    }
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
        whoToAsk: s.who_to_ask,
        status,
      })
      .where(and(eq(experiments.worldId, worldId), eq(experiments.id, experimentId)));
    await tx.update(worlds).set({ updatedAt: sql`now()` }).where(eq(worlds.id, worldId));
    return { status };
  });
}
