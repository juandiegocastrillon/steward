import { describe, expect, it } from "vitest";
import { EXPERIMENTS, EVENT_KINDS, isCorrectCall } from "../sim/scenario";
import { DECISION_SCRIPT, decisionFor } from "./decisions";
import { eventTemplate, MONITOR_SCRIPT } from "./monitor";
import { decisionEntrySchema, monitorEntrySchema } from "./types";

describe("scripts", () => {
  it("every entry parses", () => {
    for (const entries of Object.values(DECISION_SCRIPT)) for (const e of entries) decisionEntrySchema.parse(e);
    for (const entries of Object.values(MONITOR_SCRIPT)) for (const e of entries) monitorEntrySchema.parse(e);
    for (const kind of EVENT_KINDS) monitorEntrySchema.parse({ day: 6, ...eventTemplate(kind, "X", "x_flag", 6) });
  });

  it("only scripts known experiments", () => {
    const ids = new Set(EXPERIMENTS.map((e) => e.id));
    for (const id of [...Object.keys(DECISION_SCRIPT), ...Object.keys(MONITOR_SCRIPT)]) expect(ids.has(id)).toBe(true);
  });

  it("every experiment has a decision for every day from 4 on", () => {
    for (const e of EXPERIMENTS) for (let day = 4; day <= 120; day++) expect(decisionFor(e.id, day), `${e.id} day ${day}`).not.toBeNull();
  });

  it("gets 5 of 6 decision-date calls right, and the miss is low-confidence", () => {
    const calls = EXPERIMENTS.map((e) => {
      const r = decisionFor(e.id, e.decisionDay)!;
      return { r, right: isCorrectCall(e.groundTruth.correctCall, r.decision, r.segment) };
    });
    expect(calls.filter((c) => c.right)).toHaveLength(5);
    for (const c of calls.filter((c) => !c.right)) expect(c.r.confidence).toBeLessThan(0.65);
  });

  it("calls the planted traps", () => {
    expect(decisionFor("dark-mode", 5)?.decision).toBe("extend");
    expect(decisionFor("ai-summary", 14)).toMatchObject({ decision: "launch_to_segment", segment: "team_10_plus" });
    expect(["kill", "ask"]).toContain(decisionFor("pricing-page", 14)?.decision);
  });
});
