// Every cost and rate limit in one place. The budgets are placeholders the spec
// still lists as open questions; the $200/month API credit is the hard backstop.

export const APP_MONTHLY_BUDGET_USD = 40; // all visitors, per UTC calendar month
export const VISITOR_DAILY_BUDGET_USD = 3; // per visitor, per UTC day
export const RUNS_PER_VISITOR_HOUR = 10;
export const RUNS_PER_APP_HOUR = 60;
export const SIM_REQUESTS_PER_VISITOR_HOUR = 60;
// A `running` row older than this no longer blocks its world: Vercel's 120 s
// maxDuration kills a run before its `finally` can settle it.
export const STALE_RUN_MINUTES = 5;

export type AgentName = "monitor" | "review";

export type AgentConfig = {
  model: "claude-haiku-5-5" | "claude-sonnet-5-5";
  maxTokens: number; // per model call
  toolCallCap: number; // so at most toolCallCap + 1 model calls per run
  estInputPerCall: number; // tokens, for the formula worst case
  runCeilingUsd: number; // the run stops before a call could pass this
};

export const AGENTS: Record<AgentName, AgentConfig> = {
  // About $0.003 a run.
  monitor: {
    model: "claude-haiku-5-5",
    maxTokens: 2_000,
    toolCallCap: 6,
    estInputPerCall: 10_000,
    runCeilingUsd: 0.02,
  },
  // About 25K tokens in and 3K out, so about $0.08 a run.
  review: {
    model: "claude-sonnet-5-5",
    maxTokens: 8_000,
    toolCallCap: 8,
    estInputPerCall: 30_000,
    runCeilingUsd: 0.3,
  },
};

export type Limits = {
  appMonthlyBudgetUsd: number;
  visitorDailyBudgetUsd: number;
  runsPerVisitorHour: number;
  runsPerAppHour: number;
};

export const DEFAULT_LIMITS: Limits = {
  appMonthlyBudgetUsd: APP_MONTHLY_BUDGET_USD,
  visitorDailyBudgetUsd: VISITOR_DAILY_BUDGET_USD,
  runsPerVisitorHour: RUNS_PER_VISITOR_HOUR,
  runsPerAppHour: RUNS_PER_APP_HOUR,
};
