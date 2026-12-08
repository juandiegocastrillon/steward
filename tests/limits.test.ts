// Every branch of the guard's kill switch, budget and rate checks, in order.

import { describe, expect, it } from "vitest";
import { DEFAULT_LIMITS } from "../lib/agents/config";
import { checkLimits, type Usage } from "../lib/agents/limits";

const ok: Usage = {
  agentsEnabled: true,
  appSpentThisMonth: 10,
  visitorSpentToday: 1,
  visitorRunsLastHour: 2,
  appRunsLastHour: 20,
};
const check = (u: Partial<Usage>, reservation = 0.3) => checkLimits({ ...ok, ...u }, reservation, DEFAULT_LIMITS);

describe("checkLimits", () => {
  it("passes under every limit", () => {
    expect(check({})).toBeNull();
  });

  it("503 when the kill switch is off, before anything else", () => {
    expect(check({ agentsEnabled: false, appSpentThisMonth: 100 })).toEqual({ status: 503, error: "Agents are paused" });
  });

  it("402 when the reservation would take the app past its monthly budget", () => {
    expect(check({ appSpentThisMonth: 39.7 })).toBeNull();
    expect(check({ appSpentThisMonth: 39.71 })?.status).toBe(402);
    expect(check({ appSpentThisMonth: 39.71 })?.error).toMatch(/month/);
  });

  it("402 when the reservation would take the visitor past today's budget", () => {
    expect(check({ visitorSpentToday: 2.7 })).toBeNull();
    expect(check({ visitorSpentToday: 2.71 })).toEqual({
      status: 402,
      error: "Daily budget used: resets at midnight UTC",
    });
  });

  it("402 on the second run when the visitor budget is $0.01", () => {
    const limits = { ...DEFAULT_LIMITS, visitorDailyBudgetUsd: 0.01 };
    expect(checkLimits({ ...ok, visitorSpentToday: 0 }, 0.004, limits)).toBeNull();
    expect(checkLimits({ ...ok, visitorSpentToday: 0.008 }, 0.004, limits)?.status).toBe(402);
  });

  it("429 on the visitor's 11th run in an hour", () => {
    expect(check({ visitorRunsLastHour: 9 })).toBeNull();
    expect(check({ visitorRunsLastHour: 10 })?.status).toBe(429);
  });

  it("429 on the app's 61st run in an hour", () => {
    expect(check({ appRunsLastHour: 59 })).toBeNull();
    expect(check({ appRunsLastHour: 60 })?.status).toBe(429);
  });
});
