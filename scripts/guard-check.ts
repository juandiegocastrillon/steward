// `pnpm guard:check`: exercises the cost guard against the dev database
// (`.env.development.local`, never production) with a throwaway visitor and world,
// then deletes them. Covers the world lock under concurrency, the visitor budget,
// the kill switch, the hourly rate, stale runs, settling, and the cleanup cron.

import { eq, inArray, sql } from "drizzle-orm";
import { AGENTS, DEFAULT_LIMITS } from "../lib/agents/config";
import { RunMeter, worstCase } from "../lib/agents/cost";
import { GuardError, runGuarded, settleRun, startRun } from "../lib/agents/guard";
import { deleteIdleWorlds } from "../lib/cleanup";
import { db } from "../lib/db/client";
import { agentRuns, appSettings, spendLedger, visitors, worlds } from "../lib/db/schema";
import { ensureWorld } from "../lib/db/seed";

const ID = "00000000-0000-4000-8000-0000000000c5"; // the throwaway visitor and world
let failures = 0;
function check(ok: boolean, label: string, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
}

async function status(p: Promise<unknown>): Promise<number | "ok"> {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof GuardError) return e.status;
    throw e;
  }
}

async function clearRuns() {
  const runs = await db.select({ id: agentRuns.id }).from(agentRuns).where(eq(agentRuns.visitorId, ID));
  await db.delete(spendLedger).where(eq(spendLedger.visitorId, ID));
  if (runs.length) await db.delete(agentRuns).where(inArray(agentRuns.id, runs.map((r) => r.id)));
}

async function cleanup() {
  await clearRuns();
  await db.delete(visitors).where(eq(visitors.id, ID)); // the world cascades
}

async function ledgerOf(runId: string) {
  const [row] = await db.select().from(spendLedger).where(eq(spendLedger.runId, runId));
  return row;
}

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) throw new Error("DATABASE_URL is not set; run through `pnpm guard:check`");

  await cleanup();
  await db.insert(visitors).values({ id: ID, authUserId: `guard-check-${ID}`, hasAccess: true });
  await ensureWorld(ID);
  const [setting] = await db.select().from(appSettings).where(eq(appSettings.key, "agents_enabled"));
  const wasEnabled = setting?.value !== false;
  await db
    .insert(appSettings)
    .values({ key: "agents_enabled", value: true })
    .onConflictDoUpdate({ target: appSettings.key, set: { value: true } });

  try {
    // Reserve, then settle.
    const run = await startRun(ID, "review", null);
    const reserved = await ledgerOf(run.runId);
    check(Number(reserved.costUsd) === worstCase("review") && !reserved.settled, "a run reserves its worst case", reserved.costUsd);
    const meter = new RunMeter("review");
    meter.record({ input_tokens: 25_000, output_tokens: 3_000, cache_read_input_tokens: 1_000 });
    await settleRun(run, meter, true);
    const settled = await ledgerOf(run.runId);
    const [r] = await db.select().from(agentRuns).where(eq(agentRuns.id, run.runId));
    check(
      Math.abs(Number(settled.costUsd) - meter.costUsd) < 1e-6 && settled.settled && r.status === "succeeded" && r.cacheReadTokens === 1_000,
      "a finished run settles to its real cost",
      settled.costUsd,
    );

    // Two concurrent starts on one world: one wins, the other gets 409.
    await clearRuns();
    const both = await Promise.all([status(startRun(ID, "review", null)), status(startRun(ID, "review", null))]);
    check(both.filter((s) => s === "ok").length === 1 && both.includes(409), "two concurrent runs: one gets 409", both.join(", "));
    // A third, after the first committed, sees the running row.
    check((await status(startRun(ID, "review", null))) === 409, "a run while one is in progress gets 409");

    // A running row older than the stale cutoff no longer blocks.
    await db.update(agentRuns).set({ startedAt: sql`now() - interval '10 minutes'` }).where(eq(agentRuns.visitorId, ID));
    check((await status(startRun(ID, "monitor", null))) === "ok", "a stale running row doesn't block");

    // Visitor budget: $0.01 is below even one Monitor reservation, so it blocks at once;
    // with room for one run, the first passes and the second gets 402.
    await clearRuns();
    const tiny = { ...DEFAULT_LIMITS, visitorDailyBudgetUsd: 0.01 };
    const oneMonitor = worstCase("monitor");
    check((await status(startRun(ID, "monitor", null, tiny))) === 402, "a $0.01 budget blocks a run reserving more", `$${oneMonitor.toFixed(3)}`);
    const small = { ...DEFAULT_LIMITS, visitorDailyBudgetUsd: oneMonitor * 1.5 };
    const first = await runGuarded(ID, "monitor", null, async () => new Response(null), small).then(
      () => "ok",
      (e) => (e instanceof GuardError ? e.status : Promise.reject(e)),
    );
    // The no-op run settled to $0, so spend something real before the second try.
    await db.insert(spendLedger).values({ visitorId: ID, costUsd: oneMonitor.toFixed(6), settled: true });
    const second = await status(startRun(ID, "monitor", null, small));
    check(first === "ok" && second === 402, "visitor budget: first run passes, second gets 402", `${first}, ${second}`);

    // Kill switch: off blocks the next run at once, no redeploy.
    await clearRuns();
    await db.update(appSettings).set({ value: false }).where(eq(appSettings.key, "agents_enabled"));
    check((await status(startRun(ID, "monitor", null))) === 503, "kill switch off: 503");
    await db.update(appSettings).set({ value: true }).where(eq(appSettings.key, "agents_enabled"));
    check((await status(startRun(ID, "monitor", null))) === "ok", "kill switch back on: runs again");

    // Hourly rate: the visitor's 11th run in an hour gets 429.
    await clearRuns();
    const max = DEFAULT_LIMITS.runsPerVisitorHour;
    await db.insert(agentRuns).values(
      Array.from({ length: max }, () => ({ visitorId: ID, agent: "monitor", model: AGENTS.monitor.model, status: "succeeded" })),
    );
    check((await status(startRun(ID, "monitor", null))) === 429, `run ${max + 1} in an hour gets 429`);

    // A crash after recorded usage settles to that usage; one before any keeps the reservation.
    await clearRuns();
    let crashed: string | null = null;
    await runGuarded(ID, "review", null, async (m, runId) => {
      crashed = runId;
      m.record({ input_tokens: 5_000, output_tokens: 500 });
      throw new Error("boom");
    }).catch(() => {});
    const afterUsage = await ledgerOf(crashed!);
    check(Math.abs(Number(afterUsage.costUsd) - 0.015) < 1e-6 && afterUsage.settled, "a crash after a call settles to its usage", afterUsage.costUsd);
    await runGuarded(ID, "review", null, async (_m, runId) => {
      crashed = runId;
      throw new Error("boom");
    }).catch(() => {});
    const noUsage = await ledgerOf(crashed!);
    const [failed] = await db.select().from(agentRuns).where(eq(agentRuns.id, crashed!));
    check(
      Number(noUsage.costUsd) === worstCase("review") && !noUsage.settled && failed.status === "failed",
      "a crash before any usage keeps the reservation",
      noUsage.costUsd,
    );

    // Cleanup cron: an idle visitor's world goes, the ledger stays.
    await db.update(visitors).set({ lastSeen: sql`now() - interval '15 days'` }).where(eq(visitors.id, ID));
    await deleteIdleWorlds(14, ID); // only the throwaway visitor, so dev's other worlds stay
    const [world] = await db.select().from(worlds).where(eq(worlds.id, ID));
    const ledger = await db.select().from(spendLedger).where(eq(spendLedger.visitorId, ID));
    check(!world && ledger.length > 0, "cleanup deletes an idle world and keeps its ledger", `${ledger.length} ledger rows`);
  } finally {
    await db
      .update(appSettings)
      .set({ value: wasEnabled })
      .where(eq(appSettings.key, "agents_enabled"));
    await cleanup();
  }
  if (failures) throw new Error(`${failures} check(s) failed`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
