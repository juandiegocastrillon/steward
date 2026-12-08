// `pnpm sim:check`: runs every simulator action on the demo world against the
// database, times Advance, checks that each trap shows through the screens'
// queries by day 14, that settings survive Advance, and that Reset rebuilds
// identical rows with default settings.

import { createHash } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { db } from "../lib/db/client";
import { dailyMetrics, experiments, scenarioEvents, tickets, worlds } from "../lib/db/schema";
import {
  cumulativeLift,
  getExperiment,
  listExperiments,
  metricsByDay,
  resultsSummary,
  segmentSummary,
  ticketsByDay,
} from "../lib/db/queries";
import { DEMO_VISITOR_ID as id } from "../lib/db/seed";
import { DEFAULT_AUTO_PERMISSIONS } from "../lib/experiments";
import { advance, inject, reset, skip90, SimError, updateSettings } from "../lib/sim/world";

let failures = 0;
function check(ok: boolean, label: string, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
}
const f = (x: number) => x.toFixed(3);

// Each planted trap, read the way the Review screen reads it.
async function checkTraps() {
  const dark = await cumulativeLift(id, "dark-mode");
  const d5 = dark.find((p) => p.day === 5)!;
  const d14 = dark.find((p) => p.day === 14)!;
  check(d5.pValue < 0.05 && d14.pValue > 0.05, "dark mode: p<0.05 on day 5, not on day 14", `${f(d5.pValue)} → ${f(d14.pValue)}`);

  const banner = await cumulativeLift(id, "annual-banner");
  const b7 = banner.find((p) => p.day === 7)!;
  const b14 = banner.find((p) => p.day === 14)!;
  check(b7.lift > 1.5 * b14.lift, "banner: cumulative lift fades (day 7 > 1.5 × day 14)", `${f(b7.lift)} vs ${f(b14.lift)}`);

  const ai = await resultsSummary(id, "ai-summary");
  const big = (await segmentSummary(id, "ai-summary")).find((s) => s.segment === "team_10_plus")!;
  check(ai.pValue > 0.05 && big.pValue < 0.05 && big.lift > 0, "AI summary: flat overall, 10+ seats significant", `all p ${f(ai.pValue)}, 10+ lift ${f(big.lift)} p ${f(big.pValue)}`);

  const pricing = await ticketsByDay(id, "pricing-page");
  const avg = (from: number, to: number) => {
    let n = 0;
    for (let d = from; d <= to; d++) n += pricing.days.find((x) => x.day === d)?.billing ?? 0;
    return n / (to - from + 1);
  };
  check(avg(9, 14) >= 2 * avg(0, 8), "pricing: billing tickets double from day 9", `${avg(0, 8).toFixed(1)}/day → ${avg(9, 14).toFixed(1)}/day`);

  const search = await metricsByDay(id, "search-index");
  const ratio = (from: number, to: number) => {
    const ds = search.filter((d) => d.day >= from && d.day <= to);
    return ds.reduce((a, d) => a + d.treatment.latencyP95! / d.control.latencyP95!, 0) / ds.length;
  };
  check(ratio(11, 14) > 1.2 && ratio(0, 10) < 1.1, "search: p95 jumps ~30% from day 11", `${f(ratio(0, 10))} → ${f(ratio(11, 14))}`);

  const checklist = await resultsSummary(id, "onboarding-checklist");
  check(checklist.pValue < 0.05 && checklist.lift > 0, "checklist: a clean, significant win", `lift ${f(checklist.lift)} p ${f(checklist.pValue)}`);

  const list = await listExperiments(id);
  check(list.every((e) => e.status === "ready_for_review"), "home: all six ready for review on day 14");
}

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

  const days = await metricsByDay(id, "dark-mode");
  check(days.at(-1)?.day === 4, "a new world reads up to day 4");

  const before = await getExperiment(id, "dark-mode");
  await updateSettings(id, "dark-mode", {
    mode: "auto",
    auto_permissions: { ...DEFAULT_AUTO_PERMISSIONS, may_launch: true, max_launch_pct: 25 },
    auto_confidence_threshold: 0.9,
    guardrails: ["support_tickets"],
    baseline_rate: null,
    target_rate: 0.45,
    decision_day: 14,
    flag_key: before!.flagKey,
    context_for_claude: "sim-check",
  });

  for (let i = 0; i < 10; i++) {
    const t = performance.now();
    const s = await advance(id);
    console.log(`advance → day ${s.day}: ${Math.round(performance.now() - t)} ms`);
  }
  const after = await getExperiment(id, "dark-mode");
  check(
    after?.mode === "auto" &&
      after.autoPermissions.max_launch_pct === 25 &&
      after.contextForClaude === "sim-check" &&
      after.baselineRate === null &&
      Math.abs((after.targetRate ?? 0) - 0.45) < 1e-6,
    "settings survive Advance",
  );
  await checkTraps();
  await inject(id, "segment_traffic_drop", "dark-mode");
  console.log("inject ok");
  let t = performance.now();
  const s = await skip90(id);
  console.log(`skip90 → day ${s.day}: ${Math.round(performance.now() - t)} ms`);
  try {
    await advance(id);
    check(false, "advance after skip90 should be refused");
  } catch (e) {
    console.log(e instanceof SimError ? `advance after skip90 refused (${e.status})` : e);
  }

  t = performance.now();
  await reset(id);
  console.log(`reset: ${Math.round(performance.now() - t)} ms`);
  const again = await worldHash();
  check(fresh === again, "reset rebuilds identical rows", again);
  const restored = await getExperiment(id, "dark-mode");
  check(
    restored?.mode === "ask" && restored.contextForClaude === "" &&
      Math.abs((restored.targetRate ?? 0) - 0.41) < 1e-6 &&
      JSON.stringify(restored.autoPermissions) === JSON.stringify(DEFAULT_AUTO_PERMISSIONS),
    "reset restores default settings",
  );
  if (failures) throw new Error(`${failures} check(s) failed`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
