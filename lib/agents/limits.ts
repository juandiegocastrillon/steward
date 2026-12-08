// The kill switch, budget and rate checks, as a pure function of the numbers the
// guard reads, so every branch is unit-tested without a database.

import type { Limits } from "./config";

export type GuardFailure = { status: number; error: string };

export type Usage = {
  agentsEnabled: boolean;
  appSpentThisMonth: number;
  visitorSpentToday: number;
  visitorRunsLastHour: number;
  appRunsLastHour: number;
};

export function checkLimits(u: Usage, reservation: number, limits: Limits): GuardFailure | null {
  if (!u.agentsEnabled) return { status: 503, error: "Agents are paused" };
  if (u.appSpentThisMonth + reservation > limits.appMonthlyBudgetUsd)
    return { status: 402, error: "The demo's agent budget for this month is used up" };
  if (u.visitorSpentToday + reservation > limits.visitorDailyBudgetUsd)
    return { status: 402, error: "Daily budget used: resets at midnight UTC" };
  if (u.visitorRunsLastHour >= limits.runsPerVisitorHour)
    return { status: 429, error: `You can start ${limits.runsPerVisitorHour} runs an hour. Try again later.` };
  if (u.appRunsLastHour >= limits.runsPerAppHour)
    return { status: 429, error: "The demo is busy. Try again in a few minutes." };
  return null;
}

