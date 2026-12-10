import { describe, expect, it } from "vitest";
import { DEFAULT_AUTO_PERMISSIONS } from "../experiments";
import { effectOf, mayAct, type ActContext, type Call } from "./act";

const ctx: ActContext = {
  mode: "auto",
  autoPermissions: { may_stop: true, may_extend: true, may_launch: true, max_launch_pct: 50 },
  threshold: 0.8,
  tags: ["onboarding"],
  rules: [
    { id: "pricing-ask", text: "Pricing and billing experiments always use Ask", kind: "force_ask", appliesTo: ["pricing"] },
    { id: "no-dark-patterns", text: "No dark patterns", kind: "forbid", appliesTo: [] },
  ],
  status: "ready_for_review",
  decisionDay: 14,
  today: 14,
};
const launch: Call = { decision: "launch", confidence: 0.9, segment: null };

describe("mayAct", () => {
  it("acts in Auto mode within permissions and above the threshold", () => {
    expect(mayAct(ctx, launch).ok).toBe(true);
    expect(mayAct(ctx, { decision: "kill", confidence: 0.85, segment: null }).ok).toBe(true);
  });

  it("never acts in Ask mode", () => {
    expect(mayAct({ ...ctx, mode: "ask" }, launch).ok).toBe(false);
  });

  it("lets a force-Ask workspace rule win over Auto mode", () => {
    const r = mayAct({ ...ctx, tags: ["pricing"] }, launch);
    expect(r).toEqual({ ok: false, reason: "Workspace rule: Pricing and billing experiments always use Ask." });
  });

  it("needs the matching permission", () => {
    const noLaunch = { ...ctx, autoPermissions: { ...DEFAULT_AUTO_PERMISSIONS, may_launch: false } };
    expect(mayAct(noLaunch, launch).ok).toBe(false);
    expect(mayAct(noLaunch, { decision: "launch_to_segment", confidence: 0.9, segment: "team_10_plus" }).ok).toBe(false);
    const noStop = { ...ctx, autoPermissions: { ...ctx.autoPermissions, may_stop: false } };
    expect(mayAct(noStop, { decision: "kill", confidence: 0.9, segment: null }).ok).toBe(false);
  });

  it("asks below the confidence threshold", () => {
    expect(mayAct(ctx, { ...launch, confidence: 0.79 }).ok).toBe(false);
  });

  it("never applies ask or tweak on its own", () => {
    expect(mayAct(ctx, { decision: "ask", confidence: 0.99, segment: null }).ok).toBe(false);
    expect(mayAct(ctx, { decision: "tweak", confidence: 0.99, segment: null }).ok).toBe(false);
  });

  it("waits for the decision date and skips decided experiments", () => {
    expect(mayAct({ ...ctx, today: 9 }, launch).ok).toBe(false);
    expect(mayAct({ ...ctx, status: "launched" }, launch).ok).toBe(false);
  });
});

describe("effectOf", () => {
  it("launches only up to the rollout limit", () => {
    expect(effectOf(ctx, launch, 50)).toMatchObject({ status: "launched", rolloutPct: 50 });
  });

  it("stops at 0%", () => {
    expect(effectOf(ctx, { decision: "kill", confidence: 0.9, segment: null })).toMatchObject({ status: "killed", rolloutPct: 0 });
  });

  it("extends a week from the decision date, and does nothing before it", () => {
    const extend: Call = { decision: "extend", confidence: 0.9, segment: null };
    expect(effectOf(ctx, extend)).toEqual({ status: "running", decisionDay: 21 });
    expect(effectOf({ ...ctx, today: 5 }, extend)).toBeNull();
  });
});
