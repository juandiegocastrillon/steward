// Each planted trap fires at its decision day with the fixed seed.

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildWorld } from "../lib/sim/build";
import { generateDay, type MetricRow, type TicketRow } from "../lib/sim/generate";
import { EXPERIMENTS, isCorrectCall } from "../lib/sim/scenario";
import { sampleRatioCheck, twoProportionTest } from "../lib/sim/stats";

const ids = EXPERIMENTS.map((e) => e.id);
const events = EXPERIMENTS.flatMap((e) => e.events);

// Days 0..14 of the whole scenario, generated once.
const days: { metrics: MetricRow[]; tickets: TicketRow[] }[] = [];
for (let day = 0; day <= 14; day++) days.push(generateDay(day, ids, events));

function test(experimentId: string, from: number, to: number, segment = "all") {
  const sum = { control: { users: 0, conversions: 0 }, treatment: { users: 0, conversions: 0 } };
  for (let d = from; d <= to; d++) {
    for (const r of days[d].metrics) {
      if (r.experimentId !== experimentId || r.segment !== segment) continue;
      sum[r.arm].users += r.users;
      sum[r.arm].conversions += r.conversions;
    }
  }
  return twoProportionTest(sum.control, sum.treatment);
}

function latencyRatio(experimentId: string, from: number, to: number) {
  let ratio = 0;
  for (let d = from; d <= to; d++) {
    const rows = days[d].metrics.filter((r) => r.experimentId === experimentId && r.segment === "all");
    const c = rows.find((r) => r.arm === "control")!.latencyP95;
    const t = rows.find((r) => r.arm === "treatment")!.latencyP95;
    ratio += t / c;
  }
  return ratio / (to - from + 1);
}

function ticketsPerDay(experimentId: string, category: string, from: number, to: number) {
  let n = 0;
  for (let d = from; d <= to; d++) {
    for (const t of days[d].tickets) {
      if (t.experimentId === experimentId && t.category === category) n += t.count;
    }
  }
  return n / (to - from + 1);
}

describe("planted traps (fixed seed)", () => {
  it("onboarding checklist: a real, significant win by day 14", () => {
    const r = test("onboarding-checklist", 0, 14);
    expect(r.lift).toBeGreaterThan(0);
    expect(r.pValue).toBeLessThan(0.05);
  });

  it("annual banner: looks like a win on day 7, the lift fades by day 14", () => {
    const day7 = test("annual-banner", 0, 7);
    const day14 = test("annual-banner", 0, 14);
    expect(day7.pValue).toBeLessThan(0.05);
    expect(day7.lift).toBeGreaterThan(1.5 * day14.lift);
    expect(test("annual-banner", 8, 14).pValue).toBeGreaterThan(0.05); // nothing left in week 2
  });

  it("AI summary: flat overall, a real win for 10+ seat workspaces", () => {
    expect(test("ai-summary", 0, 14).pValue).toBeGreaterThan(0.05);
    const big = test("ai-summary", 0, 14, "team_10_plus");
    expect(big.lift).toBeGreaterThan(0);
    expect(big.pValue).toBeLessThan(0.05);
  });

  it("pricing page: conversions up, billing tickets double from day 9", () => {
    expect(test("pricing-page", 0, 14).lift).toBeGreaterThan(0);
    const before = ticketsPerDay("pricing-page", "billing", 0, 8);
    const after = ticketsPerDay("pricing-page", "billing", 9, 14);
    expect(after).toBeGreaterThanOrEqual(2 * before);
  });

  it("search index: treatment p95 about 30% worse from day 11", () => {
    const before = latencyRatio("search-index", 0, 10);
    const after = latencyRatio("search-index", 11, 14);
    expect(before).toBeGreaterThan(0.95);
    expect(before).toBeLessThan(1.05);
    expect(after).toBeGreaterThan(1.2);
    expect(after).toBeLessThan(1.4);
  });

  it("dark mode: p<0.05 on day 5 by luck, p>0.05 by day 14", () => {
    expect(test("dark-mode", 0, 5).pValue).toBeLessThan(0.05);
    expect(test("dark-mode", 0, 14).pValue).toBeGreaterThan(0.05);
  });

  it("no experiment fails the sample-ratio check without an injected event", () => {
    for (const id of ids) {
      const r = test(id, 0, 14);
      expect(sampleRatioCheck(r.control.users, r.treatment.users).mismatch).toBe(false);
    }
  });
});

describe("determinism", () => {
  const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");

  it("buildWorld gives identical rows every time", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(hash(buildWorld(id))).toBe(hash(buildWorld(id)));
  });

  it("a day generated alone equals the same day from a full run", () => {
    expect(hash(generateDay(9, ids, events))).toBe(hash(days[9]));
  });
});

describe("injected events", () => {
  it("a traffic drop in one segment trips the sample-ratio check", () => {
    const drop = [
      ...events,
      { dayOffset: 0, kind: "segment_traffic_drop" as const, experimentId: "dark-mode", payload: {} },
    ];
    const sum = { c: 0, t: 0 };
    for (let d = 0; d <= 3; d++) {
      for (const r of generateDay(d, ["dark-mode"], drop).metrics) {
        if (r.segment !== "all") continue;
        if (r.arm === "control") sum.c += r.users;
        else sum.t += r.users;
      }
    }
    expect(sampleRatioCheck(sum.c, sum.t).mismatch).toBe(true);
  });
});

describe("isCorrectCall", () => {
  it("accepts any listed call, and checks the segment of launch_to_segment", () => {
    expect(isCorrectCall("kill|extend", "extend")).toBe(true);
    expect(isCorrectCall("kill|extend", "launch")).toBe(false);
    expect(isCorrectCall("launch_to_segment:team_10_plus", "launch_to_segment", "team_10_plus")).toBe(true);
    expect(isCorrectCall("launch_to_segment:team_10_plus", "launch_to_segment", "solo")).toBe(false);
  });
});
