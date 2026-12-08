import { describe, expect, it } from "vitest";
import { normalCdf, sampleRatioCheck, twoProportionTest } from "./stats";

describe("twoProportionTest", () => {
  it("matches a hand-computed z-test", () => {
    const r = twoProportionTest({ users: 1000, conversions: 100 }, { users: 1000, conversions: 130 });
    expect(r.lift).toBeCloseTo(0.3, 6);
    expect(r.pValue).toBeCloseTo(0.0357, 3); // z ≈ 2.10
    expect(r.ciLow).toBeGreaterThan(0);
    expect(r.ciHigh).toBeGreaterThan(r.lift);
  });

  it("gives p = 1 and zero lift for identical arms", () => {
    const r = twoProportionTest({ users: 500, conversions: 50 }, { users: 500, conversions: 50 });
    expect(r.lift).toBe(0);
    expect(r.pValue).toBeCloseTo(1, 6);
  });
});

describe("normalCdf", () => {
  it("hits known points", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 4);
  });
});

describe("sampleRatioCheck", () => {
  it("passes an even split and flags a lopsided one", () => {
    expect(sampleRatioCheck(10_000, 10_050).mismatch).toBe(false);
    expect(sampleRatioCheck(10_000, 9_000).mismatch).toBe(true);
  });
});
