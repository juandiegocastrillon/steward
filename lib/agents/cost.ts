// Prices and metering. Prices are USD per million tokens, from
// https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-12-08).
// Cache reads are 0.05x input on Sonnet 5.5 and 0.1x on Haiku 5.5; 5-minute cache
// writes are 1.25x and 1-hour writes 2x. Haiku 5.5 charges 5x for a request whose
// prompt (input + cache reads + cache writes) is over 100,000 tokens.

import { AGENTS, type AgentConfig, type AgentName } from "./config";

export type Rates = { input: number; write5m: number; write1h: number; read: number; output: number };
type Model = AgentConfig["model"];

export const PRICES: Record<Model, { base: Rates; longPrompt?: { over: number; rates: Rates } }> = {
  "claude-sonnet-5-5": {
    base: { input: 2, write5m: 2.5, write1h: 4, read: 0.1, output: 10 },
  },
  "claude-haiku-5-5": {
    base: { input: 0.1, write5m: 0.125, write1h: 0.2, read: 0.01, output: 0.5 },
    longPrompt: { over: 100_000, rates: { input: 0.5, write5m: 0.625, write1h: 1, read: 0.05, output: 2.5 } },
  },
};

// The `usage` fields we price, from a Messages API response (plain or beta).
export type UsageLike = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
};

const M = 1_000_000;

export function costOf(model: Model, usage: UsageLike): number {
  const read = usage.cache_read_input_tokens ?? 0;
  const written = usage.cache_creation_input_tokens ?? 0;
  const written1h = Math.min(usage.cache_creation?.ephemeral_1h_input_tokens ?? 0, written);
  const written5m = written - written1h;
  const prompt = usage.input_tokens + read + written;

  const p = PRICES[model];
  const r = p.longPrompt && prompt > p.longPrompt.over ? p.longPrompt.rates : p.base;
  return (
    (usage.input_tokens * r.input +
      written5m * r.write5m +
      written1h * r.write1h +
      read * r.read +
      usage.output_tokens * r.output) /
    M
  );
}

// The most one model call can cost: the estimated input uncached, every output token used.
export function worstCallCost(agent: AgentConfig): number {
  return costOf(agent.model, { input_tokens: agent.estInputPerCall, output_tokens: agent.maxTokens });
}

// What a run reserves before it starts: every allowed call at its worst, capped by
// the run ceiling (which the meter enforces).
export function worstCase(name: AgentName): number {
  const agent = AGENTS[name];
  const formula = (agent.toolCallCap + 1) * worstCallCost(agent);
  return Math.min(formula, agent.runCeilingUsd);
}

// Tracks one run's model calls. The agent loop asks `canAfford()` before each call
// and `record(usage)` after it.
export class RunMeter {
  calls = 0;
  costUsd = 0;
  inputTokens = 0;
  outputTokens = 0;
  cacheReadTokens = 0;
  cacheWriteTokens = 0;

  constructor(readonly agent: AgentName) {}

  get config(): AgentConfig {
    return AGENTS[this.agent];
  }

  // False once another call could take the run past its ceiling or its call cap.
  canAfford(): boolean {
    const c = this.config;
    if (this.calls >= c.toolCallCap + 1) return false;
    return this.costUsd + worstCallCost(c) <= c.runCeilingUsd + 1e-9;
  }

  record(usage: UsageLike): number {
    const cost = costOf(this.config.model, usage);
    this.calls++;
    this.costUsd += cost;
    this.inputTokens += usage.input_tokens;
    this.outputTokens += usage.output_tokens;
    this.cacheReadTokens += usage.cache_read_input_tokens ?? 0;
    this.cacheWriteTokens += usage.cache_creation_input_tokens ?? 0;
    return cost;
  }
}
