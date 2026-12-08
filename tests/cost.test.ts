// Metering: prices from the pricing page, the reservation, and the run meter.

import { describe, expect, it } from "vitest";
import { AGENTS } from "../lib/agents/config";
import { costOf, RunMeter, worstCallCost, worstCase } from "../lib/agents/cost";

describe("costOf", () => {
  it("prices Sonnet 5.5 input and output", () => {
    // 25K in at $2/M + 3K out at $10/M
    expect(costOf("claude-sonnet-5-5", { input_tokens: 25_000, output_tokens: 3_000 })).toBeCloseTo(0.08, 10);
  });

  it("prices cache reads at 0.05x and 5-minute and 1-hour writes at 1.25x and 2x on Sonnet 5.5", () => {
    const cost = costOf("claude-sonnet-5-5", {
      input_tokens: 0,
      output_tokens: 0,
      cache_read_input_tokens: 1_000_000,
      cache_creation_input_tokens: 3_000_000,
      cache_creation: { ephemeral_5m_input_tokens: 2_000_000, ephemeral_1h_input_tokens: 1_000_000 },
    });
    expect(cost).toBeCloseTo(0.1 + 2 * 2.5 + 4, 10);
  });

  it("treats cache writes without a TTL breakdown as 5-minute writes", () => {
    const cost = costOf("claude-sonnet-5-5", {
      input_tokens: 0,
      output_tokens: 0,
      cache_creation_input_tokens: 1_000_000,
    });
    expect(cost).toBeCloseTo(2.5, 10);
  });

  it("prices Haiku 5.5 up to 100K prompt tokens at the base rates", () => {
    const cost = costOf("claude-haiku-5-5", {
      input_tokens: 90_000,
      output_tokens: 2_000,
      cache_read_input_tokens: 10_000,
    });
    expect(cost).toBeCloseTo((90_000 * 0.1 + 2_000 * 0.5 + 10_000 * 0.01) / 1e6, 12);
  });

  it("prices a Haiku 5.5 prompt over 100K tokens at the long-prompt rates, cache reads included", () => {
    const cost = costOf("claude-haiku-5-5", {
      input_tokens: 90_000,
      output_tokens: 2_000,
      cache_read_input_tokens: 10_001,
    });
    expect(cost).toBeCloseTo((90_000 * 0.5 + 2_000 * 2.5 + 10_001 * 0.05) / 1e6, 12);
  });
});

describe("worstCase", () => {
  it("is capped by the run ceiling for Review", () => {
    // 9 calls x (30K in + 8K out) = $1.26 by formula
    expect(9 * worstCallCost(AGENTS.review)).toBeCloseTo(1.26, 10);
    expect(worstCase("review")).toBe(AGENTS.review.runCeilingUsd);
  });

  it("uses the formula for Monitor when it's under the ceiling", () => {
    expect(worstCase("monitor")).toBeCloseTo(7 * 0.002, 10);
    expect(worstCase("monitor")).toBeLessThanOrEqual(AGENTS.monitor.runCeilingUsd);
  });
});

describe("RunMeter", () => {
  it("totals usage and cost across calls", () => {
    const m = new RunMeter("review");
    m.record({ input_tokens: 10_000, output_tokens: 1_000, cache_read_input_tokens: 5_000 });
    m.record({ input_tokens: 2_000, output_tokens: 500, cache_creation_input_tokens: 1_000 });
    expect(m.calls).toBe(2);
    expect(m.inputTokens).toBe(12_000);
    expect(m.outputTokens).toBe(1_500);
    expect(m.cacheReadTokens).toBe(5_000);
    expect(m.cacheWriteTokens).toBe(1_000);
    expect(m.costUsd).toBeCloseTo((12_000 * 2 + 1_500 * 10 + 5_000 * 0.1 + 1_000 * 2.5) / 1e6, 12);
  });

  it("stops a run before the next call could pass the ceiling", () => {
    const m = new RunMeter("review");
    expect(m.canAfford()).toBe(true);
    // $0.15 spent + $0.14 worst next call = $0.29, still under $0.30
    m.record({ input_tokens: 75_000, output_tokens: 0 });
    expect(m.canAfford()).toBe(true);
    // $0.17 spent + $0.14 = $0.31
    m.record({ input_tokens: 10_000, output_tokens: 0 });
    expect(m.canAfford()).toBe(false);
  });

  it("stops a run at the call cap", () => {
    const m = new RunMeter("monitor");
    for (let i = 0; i < AGENTS.monitor.toolCallCap + 1; i++) {
      expect(m.canAfford()).toBe(true);
      m.record({ input_tokens: 100, output_tokens: 10 });
    }
    expect(m.canAfford()).toBe(false);
  });
});
