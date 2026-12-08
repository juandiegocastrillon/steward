// The one gate every agent run passes. After sign-in and the access cookie
// (lib/agents/route.ts): kill switch, app budget, visitor budget, hourly rates,
// one run at a time per world.
// The budget checks reserve the run's worst-case cost in `spend_ledger` inside the
// same transaction as the world lock, so two quick clicks can't both slip under a
// cap. When the run ends, the reservation settles to the real cost.

import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "../db/client";
import { agentRuns, appSettings, spendLedger, worlds } from "../db/schema";
import { AGENTS, DEFAULT_LIMITS, STALE_RUN_MINUTES, type AgentName, type Limits } from "./config";
import { RunMeter, worstCase } from "./cost";
import { checkLimits } from "./limits";

export class GuardError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Postgres "lock_not_available", from FOR UPDATE NOWAIT. Drizzle may wrap the driver error.
function isLockBusy(e: unknown): boolean {
  for (let x: unknown = e; x && typeof x === "object"; x = (x as { cause?: unknown }).cause) {
    if ((x as { code?: string }).code === "55P03") return true;
  }
  return false;
}

const num = (v: unknown) => Number(v ?? 0);

export type StartedRun = { runId: string; ledgerId: number; reservation: number };

// Checks the limits and, if they pass, records the run and its reservation.
// The world is the visitor's (world id = visitor id).
export async function startRun(
  visitorId: string,
  agent: AgentName,
  experimentId: string | null,
  limits: Limits = DEFAULT_LIMITS,
): Promise<StartedRun> {
  const reservation = worstCase(agent);
  try {
    return await db.transaction(async (tx) => {
      // Serializes runs on one world; a second click fails at once instead of waiting.
      const [world] = await tx
        .select({ id: worlds.id })
        .from(worlds)
        .where(eq(worlds.id, visitorId))
        .for("update", { noWait: true });
      if (!world) throw new GuardError(409, "Open the app once to create your world first");

      const [row] = await tx.execute<{
        enabled: boolean | null;
        app_month: string;
        visitor_today: string;
        visitor_hour: string;
        app_hour: string;
        running: string;
      }>(sql`
        select
          (select (value)::boolean from ${appSettings} where key = 'agents_enabled') as enabled,
          (select coalesce(sum(cost_usd), 0) from ${spendLedger}
            where created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc') as app_month,
          (select coalesce(sum(cost_usd), 0) from ${spendLedger}
            where visitor_id = ${visitorId}
              and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') as visitor_today,
          (select count(*) from ${agentRuns}
            where visitor_id = ${visitorId} and started_at > now() - interval '1 hour') as visitor_hour,
          (select count(*) from ${agentRuns} where started_at > now() - interval '1 hour') as app_hour,
          (select count(*) from ${agentRuns}
            where visitor_id = ${visitorId} and status = 'running'
              and started_at > now() - make_interval(mins => ${STALE_RUN_MINUTES})) as running
      `).then((r) => r.rows);

      const failure = checkLimits(
        {
          agentsEnabled: row.enabled !== false, // a missing row means enabled
          appSpentThisMonth: num(row.app_month),
          visitorSpentToday: num(row.visitor_today),
          visitorRunsLastHour: num(row.visitor_hour),
          appRunsLastHour: num(row.app_hour),
        },
        reservation,
        limits,
      );
      if (failure) throw new GuardError(failure.status, failure.error);
      if (num(row.running) > 0) throw new GuardError(409, "A run is already in progress");

      const [run] = await tx
        .insert(agentRuns)
        .values({ visitorId, agent, model: AGENTS[agent].model, experimentId, status: "running" })
        .returning({ id: agentRuns.id });
      const [ledger] = await tx
        .insert(spendLedger)
        .values({ visitorId, runId: run.id, costUsd: reservation.toFixed(6) })
        .returning({ id: spendLedger.id });
      return { runId: run.id, ledgerId: ledger.id, reservation };
    });
  } catch (e) {
    if (isLockBusy(e)) throw new GuardError(409, "A run is already in progress");
    throw e;
  }
}

// Ends a run. With usage known, the run and its ledger row get the real cost; a run
// that failed before any usage came back keeps its reservation, since we can't know
// what it spent.
export async function settleRun(run: StartedRun, meter: RunMeter, ok: boolean, transcript?: unknown) {
  const known = ok || meter.calls > 0;
  const cost = known ? meter.costUsd : run.reservation;
  await db.transaction(async (tx) => {
    await tx
      .update(agentRuns)
      .set({
        status: ok ? "succeeded" : "failed",
        finishedAt: sql`now()`,
        inputTokens: meter.inputTokens,
        outputTokens: meter.outputTokens,
        cacheReadTokens: meter.cacheReadTokens,
        cacheWriteTokens: meter.cacheWriteTokens,
        costUsd: cost.toFixed(6),
        ...(transcript === undefined ? {} : { transcript }),
      })
      .where(eq(agentRuns.id, run.runId));
    await tx
      .update(spendLedger)
      .set({ costUsd: cost.toFixed(6), settled: known })
      .where(and(eq(spendLedger.id, run.ledgerId), eq(spendLedger.settled, false)));
  });
}

// Runs `fn` under the full guard and always settles. `fn` gets the run's meter and
// id; the agent loop must check `meter.canAfford()` before each model call and
// `meter.record(response.usage)` after it.
export async function runGuarded(
  visitorId: string,
  agent: AgentName,
  experimentId: string | null,
  fn: (meter: RunMeter, runId: string) => Promise<Response>,
  limits: Limits = DEFAULT_LIMITS,
): Promise<Response> {
  const run = await startRun(visitorId, agent, experimentId, limits);
  const meter = new RunMeter(agent);
  let ok = false;
  try {
    const response = await fn(meter, run.runId);
    ok = true;
    return response;
  } finally {
    await settleRun(run, meter, ok);
  }
}

// The kill switch's current state (a missing row means on).
export async function agentsEnabled(): Promise<boolean> {
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, "agents_enabled"));
  return row?.value !== false;
}

// For the budget meter: what this visitor has spent (or reserved) today, UTC.
export async function visitorSpentToday(visitorId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${spendLedger.costUsd}), 0)` })
    .from(spendLedger)
    .where(
      and(
        eq(spendLedger.visitorId, visitorId),
        gte(spendLedger.createdAt, sql`date_trunc('day', now() at time zone 'utc') at time zone 'utc'`),
      ),
    );
  return num(row?.total);
}
