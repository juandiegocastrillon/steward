import { describe, expect, it } from "vitest";
import { cumulativeSeries, summarize, toMetricDays } from "./series";
import { dateToDay } from "./clock";
import { twoProportionTest } from "./stats";

const rows = [
  { date: "2026-03-02", arm: "control", users: 1000, conversions: 300, revenue: "0", latencyP95: 400 },
  { date: "2026-03-02", arm: "treatment", users: 1000, conversions: 330, revenue: "0", latencyP95: 410 },
  { date: "2026-03-03", arm: "treatment", users: 1100, conversions: 320, revenue: "12.50", latencyP95: 420 },
  { date: "2026-03-03", arm: "control", users: 1050, conversions: 310, revenue: "0", latencyP95: 405 },
];

describe("series", () => {
  const days = toMetricDays(rows, dateToDay);

  it("groups rows into days, in order, with both arms", () => {
    expect(days.map((d) => d.day)).toEqual([0, 1]);
    expect(days[1].treatment).toEqual({ users: 1100, conversions: 320, revenue: 12.5, latencyP95: 420 });
  });

  it("cumulative series ends at the full summary", () => {
    const series = cumulativeSeries(days);
    const all = summarize(days);
    expect(series).toHaveLength(2);
    expect(series[0].lift).toBeCloseTo(0.1, 6);
    expect(series[1].lift).toBeCloseTo(all.lift, 9);
    expect(series[1].pValue).toBeCloseTo(all.pValue, 9);
    expect(all.lift).toBeCloseTo(
      twoProportionTest({ users: 2050, conversions: 610 }, { users: 2100, conversions: 650 }).lift,
      9,
    );
  });

  it("summarize reports revenue per user and the sample-ratio check", () => {
    const s = summarize(days);
    expect(s.revenuePerUser.treatment).toBeCloseTo(12.5 / 2100, 9);
    expect(s.srm.mismatch).toBe(false);
    expect(s.days).toBe(2);
  });
});
