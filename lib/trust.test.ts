import { describe, expect, it } from "vitest";
import { autoSuggestion, backtestCalls, backtestSummary, calibration, measuredFor } from "./trust";

describe("backtest headline numbers", () => {
  const s = backtestSummary();

  it("has 24 past experiments", () => expect(s.n).toBe(24));

  it("Claude is right more often than the team and p<0.05", () => {
    expect(s.claude.right).toBe(20);
    expect(s.team.right).toBe(16);
    expect(s.p05.right).toBe(16);
  });

  it("Claude predicts more accurately and is better calibrated than the team", () => {
    expect(s.claude.mae).toBeLessThan(s.team.mae);
    expect(s.claude.brier).toBeLessThan(s.team.brier);
  });

  it("Claude stops more rolled-back launches than p<0.05 at the same false-alarm rate, and misses some", () => {
    expect(s.p05).toMatchObject({ launches: 15, reversed: 6, goodLaunches: 11, blockedGood: 2 });
    expect(s.claude).toMatchObject({ launches: 11, reversed: 2, blockedGood: 2, caught: 5 });
    expect(s.reversalBaseRate).toBeCloseTo(0.4);
  });
});

describe("calibration", () => {
  it("buckets calls by confidence", () => {
    const points = calibration(backtestCalls("claude"));
    expect(points.reduce((a, p) => a + p.n, 0)).toBe(24);
    for (const p of points) expect(p.right).toBeGreaterThanOrEqual(0);
  });
});

describe("autoSuggestion", () => {
  const rules = [{ id: "pricing-ask", text: "Pricing always uses Ask", kind: "force_ask", appliesTo: ["pricing"] }];
  it("suggests Auto where the record on similar experiments is strong", () => {
    expect(autoSuggestion(["onboarding"])).toEqual({ right: 9, of: 10 });
    expect(autoSuggestion(["search", "performance"])).toEqual({ right: 5, of: 5 });
  });
  it("not where it is weak or thin", () => {
    expect(autoSuggestion(["ui"])).toBeNull();
    expect(autoSuggestion(["ai", "notes"])).toBeNull();
  });
  it("never where a rule forces Ask", () => {
    expect(autoSuggestion(["pricing", "billing"], rules)).toBeNull();
  });
});

describe("measuredFor", () => {
  const o = { control: 0.3, treatment: 0.31, segmentLaunch: 0.305 };
  it("measures the call that was made", () => {
    expect(measuredFor("launch", o)).toBe(0.31);
    expect(measuredFor("kill", o)).toBe(0.3);
    expect(measuredFor("tweak", o)).toBe(0.3);
    expect(measuredFor("launch_to_segment", o)).toBe(0.305);
    expect(measuredFor("extend", o)).toBe(0.31);
    expect(measuredFor("launch", {})).toBeNull();
  });
});
