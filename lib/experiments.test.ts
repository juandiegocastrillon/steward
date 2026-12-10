import { describe, expect, it } from "vitest";
import {
  DEFAULT_AUTO_PERMISSIONS,
  forcedAsk,
  readAutoPermissions,
  rulesFor,
  settingsSchema,
  statusForDecisionDay,
  type Settings,
} from "./experiments";

const valid: Settings = {
  mode: "auto",
  auto_permissions: { may_stop: true, may_extend: false, may_launch: true, max_launch_pct: 25 },
  auto_confidence_threshold: 0.85,
  guardrails: ["support_tickets", "latency_p95"],
  baseline_rate: 0.4,
  target_rate: 0.41,
  decision_day: 21,
  flag_key: "dark_mode_default",
  context_for_claude: "A webinar on day 10 brings large-workspace trials.",
  who_to_ask: "Maya Chen (Activation PM)",
};

describe("settings", () => {
  it("accepts a valid form", () => {
    expect(settingsSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["an unknown mode", { mode: "yolo" }],
    ["a decision day before day 7", { decision_day: 6 }],
    ["a decision day after day 28", { decision_day: 29 }],
    ["a fractional decision day", { decision_day: 14.5 }],
    ["a launch cap off the list", { auto_permissions: { ...valid.auto_permissions, max_launch_pct: 60 } }],
    ["a threshold above 95%", { auto_confidence_threshold: 0.99 }],
    ["an unknown guardrail", { guardrails: ["vibes"] }],
    ["an extra key", { status: "launched" }],
    ["a target rate of 0", { target_rate: 0 }],
    ["a baseline above 100%", { baseline_rate: 1.2 }],
  ])("rejects %s", (_, patch) => {
    expect(settingsSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });

  it("allows a test with no baseline yet", () => {
    expect(settingsSchema.safeParse({ ...valid, baseline_rate: null }).success).toBe(true);
  });

  it("fills missing permissions with the defaults", () => {
    expect(readAutoPermissions({})).toEqual(DEFAULT_AUTO_PERMISSIONS);
    expect(readAutoPermissions({ may_launch: true }).may_launch).toBe(true);
    expect(readAutoPermissions(null)).toEqual(DEFAULT_AUTO_PERMISSIONS);
  });

  it("moves the status with the decision date", () => {
    expect(statusForDecisionDay("running", 7, 9)).toBe("ready_for_review");
    expect(statusForDecisionDay("running", 9, 9)).toBe("ready_for_review");
    expect(statusForDecisionDay("ready_for_review", 21, 14)).toBe("running");
    expect(statusForDecisionDay("launched", 21, 14)).toBe("launched");
  });
});

describe("workspace rules", () => {
  const rules = [
    { id: "pricing-ask", text: "Pricing always uses Ask", kind: "force_ask", appliesTo: ["pricing"] },
    { id: "no-dark", text: "No dark patterns", kind: "forbid", appliesTo: [] },
  ];
  it("applies a rule with no tags to everyone, and a tagged rule to matching experiments", () => {
    expect(rulesFor(rules, ["ui"]).map((r) => r.id)).toEqual(["no-dark"]);
    expect(rulesFor(rules, ["pricing", "billing"]).map((r) => r.id)).toEqual(["pricing-ask", "no-dark"]);
  });
  it("forces Ask only where a force_ask rule matches", () => {
    expect(forcedAsk(rules, ["pricing"])?.id).toBe("pricing-ask");
    expect(forcedAsk(rules, ["ui"])).toBeNull();
  });
});
