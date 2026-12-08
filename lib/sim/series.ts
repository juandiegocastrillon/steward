// Pure helpers that turn daily per-arm rows into what the Review screen and the
// agents read: cumulative results and per-day series.

import { twoProportionTest, sampleRatioCheck, type TestResult } from "./stats";

export type ArmDay = { users: number; conversions: number; revenue: number; latencyP95: number | null };
export type MetricDay = { day: number; date: string; control: ArmDay; treatment: ArmDay };

export type Summary = TestResult & {
  srm: { pValue: number; mismatch: boolean };
  revenuePerUser: { control: number; treatment: number };
  days: number;
};

const EMPTY: ArmDay = { users: 0, conversions: 0, revenue: 0, latencyP95: null };

function sum(days: readonly MetricDay[], arm: "control" | "treatment") {
  return days.reduce(
    (a, d) => ({
      users: a.users + d[arm].users,
      conversions: a.conversions + d[arm].conversions,
      revenue: a.revenue + d[arm].revenue,
    }),
    { users: 0, conversions: 0, revenue: 0 },
  );
}

// The test over all the given days (cumulative from the first).
export function summarize(days: readonly MetricDay[]): Summary {
  const c = sum(days, "control");
  const t = sum(days, "treatment");
  return {
    ...twoProportionTest(c, t),
    srm: sampleRatioCheck(c.users, t.users),
    revenuePerUser: {
      control: c.users ? c.revenue / c.users : 0,
      treatment: t.users ? t.revenue / t.users : 0,
    },
    days: days.length,
  };
}

export type CumulativePoint = {
  day: number;
  lift: number;
  ciLow: number;
  ciHigh: number;
  pValue: number;
};

// The cumulative test as it stood at the end of each day: what someone peeking
// daily would have seen.
export function cumulativeSeries(days: readonly MetricDay[]): CumulativePoint[] {
  const c = { users: 0, conversions: 0 };
  const t = { users: 0, conversions: 0 };
  return days.map((d) => {
    c.users += d.control.users;
    c.conversions += d.control.conversions;
    t.users += d.treatment.users;
    t.conversions += d.treatment.conversions;
    const r = twoProportionTest(c, t);
    return { day: d.day, lift: r.lift, ciLow: r.ciLow, ciHigh: r.ciHigh, pValue: r.pValue };
  });
}

// Groups flat rows (one per day and arm) into one entry per day.
export function toMetricDays(
  rows: readonly { date: string; arm: string; users: number; conversions: number; revenue: string | number; latencyP95: number | null }[],
  dateToDay: (date: string) => number,
): MetricDay[] {
  const byDate = new Map<string, MetricDay>();
  for (const r of rows) {
    let d = byDate.get(r.date);
    if (!d) {
      d = { day: dateToDay(r.date), date: r.date, control: EMPTY, treatment: EMPTY };
      byDate.set(r.date, d);
    }
    if (r.arm !== "control" && r.arm !== "treatment") continue;
    d[r.arm] = {
      users: r.users,
      conversions: r.conversions,
      revenue: Number(r.revenue),
      latencyP95: r.latencyP95,
    };
  }
  return [...byDate.values()].sort((a, b) => a.day - b.day);
}
