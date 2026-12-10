import { describe, expect, it } from "vitest";
import { BACKTEST } from "./mock/backtest";
import { autoSuggestion, measuredFor, outcomeOf, pastOutcome, recordByTag, recordOf, verdictFor } from "./trust";

const rules = [{ id: "pricing-ask", text: "Pricing always uses Ask", kind: "force_ask", appliesTo: ["pricing"] }];

describe("backtest track record", () => {
  it("Claude is right on 20 of 24, the team on 16, and Claude wins 6 of 8 disagreements", () => {
    expect(recordOf()).toEqual({ n: 24, claudeRight: 20, teamRight: 16, disagreed: 8, claudeWonDisagreements: 6 });
  });

  it("is strong on onboarding and search, weaker on pricing", () => {
    const byTag = Object.fromEntries(recordByTag().map((r) => [r.tag, r]));
    expect(byTag.onboarding).toMatchObject({ n: 10, claudeRight: 9, teamRight: 7 });
    expect(byTag.search).toMatchObject({ n: 5, claudeRight: 5 });
    expect(byTag.pricing).toMatchObject({ n: 5, claudeRight: 3 });
  });

  it("stops 11 bad ideas, ships 2 bad ones and holds back 2 good ones", () => {
    const count = (o: string) => BACKTEST.filter((e) => pastOutcome(e) === o).length;
    expect([count("stopped_bad"), count("shipped_bad"), count("held_back_good"), count("shipped_good")]).toEqual([11, 2, 2, 9]);
  });
});

describe("outcomeOf", () => {
  it("reads a call in ship / don't-ship terms", () => {
    expect(outcomeOf(false, false)).toBe("stopped_bad");
    expect(outcomeOf(true, false)).toBe("shipped_bad");
    expect(outcomeOf(false, true)).toBe("held_back_good");
    expect(outcomeOf(true, true)).toBe("shipped_good");
  });
});

describe("verdictFor", () => {
  it("suggests Auto, keeps Ask, defers to a rule, or says it's too few to tell", () => {
    expect(verdictFor("onboarding", rules)).toBe("auto");
    expect(verdictFor("search", rules)).toBe("auto");
    expect(verdictFor("pricing", rules)).toBe("rule");
    expect(verdictFor("pricing")).toBe("ask");
    expect(verdictFor("ui", rules)).toBe("thin");
    expect(verdictFor("notes", rules)).toBe("thin");
  });
});

describe("autoSuggestion", () => {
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
