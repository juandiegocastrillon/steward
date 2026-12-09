// The shapes of the scripted agents' responses. The agents are lookups, not model
// calls: lib/mock/monitor.ts and decisions.ts hold hand-written entries keyed to the
// experiment and the simulated day, and a unit test parses every entry with these.

import { z } from "zod";

// What the side panel replays, one line at a time.
export const stepsSchema = z.array(z.string().min(1)).min(3).max(8);

export const SEVERITIES = ["info", "warning", "critical"] as const;

export const monitorEntrySchema = z.object({
  day: z.int().min(0),
  severity: z.enum(SEVERITIES),
  metric: z.string().min(1),
  summary: z.string().min(1),
  evidence: z.array(z.string().min(1)).min(1),
  steps: stepsSchema,
});
export type MonitorEntry = z.infer<typeof monitorEntrySchema>;

export const DECISIONS = ["launch", "launch_to_segment", "extend", "tweak", "kill", "ask"] as const;
export type Decision = (typeof DECISIONS)[number];

export const CHECK_STATUSES = ["pass", "warn", "fail"] as const;
export const checkSchema = z.object({
  name: z.string().min(1),
  status: z.enum(CHECK_STATUSES),
  detail: z.string().min(1),
});
export type Check = z.infer<typeof checkSchema>;

// Three layers: the workspace's and experiment's rules, the statistical traps, and
// signals from outside the primary metric (tickets, latency, revenue).
export const checksSchema = z.object({
  rules: z.array(checkSchema).min(1),
  traps: z.array(checkSchema).min(1),
  outside: z.array(checkSchema).min(1),
});
export type Checks = z.infer<typeof checksSchema>;

const rate = z.number().min(0).max(1);

export const decisionEntrySchema = z
  .object({
    day: z.int().min(0), // the first day this entry applies
    decision: z.enum(DECISIONS),
    segment: z.string().nullable(),
    tweak: z.string().nullable(),
    // The primary metric's rate at 90 days if the call is followed, with a 95% interval.
    predicted_rate_90d: rate,
    predicted_low: rate,
    predicted_high: rate,
    confidence: z.number().min(0).max(1),
    checks: checksSchema,
    rationale: z.string().min(1),
    evidence: z.array(z.string().min(1)).min(1),
    risks: z.array(z.string().min(1)),
    what_would_change_my_mind: z.string().min(1),
    steps: stepsSchema,
  })
  .refine((e) => e.predicted_low <= e.predicted_rate_90d && e.predicted_rate_90d <= e.predicted_high, {
    message: "predicted rate must sit inside its interval",
  })
  .refine((e) => (e.decision === "launch_to_segment") === (e.segment !== null), {
    message: "segment is set exactly for launch_to_segment",
  })
  .refine((e) => (e.decision === "tweak") === (e.tweak !== null), {
    message: "tweak is set exactly for a tweak call",
  });
export type DecisionEntry = z.infer<typeof decisionEntrySchema>;
