// The experiment settings form: its shape, defaults and checks, shared by the
// Setup page, PATCH /api/experiments/[id] and the seed. No database here.

import { z } from "zod";

export const MODES = ["ask", "auto"] as const;
export const GUARDRAILS = ["support_tickets", "latency_p95", "revenue"] as const;
export const LAUNCH_PCTS = [10, 25, 50, 100] as const;
export const DECISION_DAY_MIN = 7;
export const DECISION_DAY_MAX = 28;

// What Auto mode lets Review do to the simulated flag on its own (enforced in code in step 7).
export const autoPermissionsSchema = z.object({
  may_stop: z.boolean(),
  may_extend: z.boolean(),
  may_launch: z.boolean(),
  max_launch_pct: z.literal(LAUNCH_PCTS),
});
export type AutoPermissions = z.infer<typeof autoPermissionsSchema>;

export const DEFAULT_AUTO_PERMISSIONS: AutoPermissions = {
  may_stop: true,
  may_extend: true,
  may_launch: false,
  max_launch_pct: 50,
};
export const DEFAULT_MODE = "ask";
export const DEFAULT_CONFIDENCE_THRESHOLD = 0.8;

export const settingsSchema = z
  .object({
    mode: z.enum(MODES),
    auto_permissions: autoPermissionsSchema,
    auto_confidence_threshold: z.number().min(0.5).max(0.95),
    guardrails: z.array(z.enum(GUARDRAILS)).max(GUARDRAILS.length),
    baseline_rate: z.number().min(0).max(1).nullable(),
    target_rate: z.number().gt(0).max(1),
    decision_day: z.int().min(DECISION_DAY_MIN).max(DECISION_DAY_MAX),
    flag_key: z.string().min(1).max(100),
    context_for_claude: z.string().max(4000),
    who_to_ask: z.string().trim().max(200),
  })
  .strict();
export type Settings = z.infer<typeof settingsSchema>;

// Reads a stored `auto_permissions` value, falling back to the defaults for any
// key that is missing or malformed.
export function readAutoPermissions(value: unknown): AutoPermissions {
  const parsed = autoPermissionsSchema.partial().safeParse(value);
  return { ...DEFAULT_AUTO_PERMISSIONS, ...(parsed.success ? parsed.data : {}) };
}

// A workspace rule as the settings check needs it.
export type RuleForCheck = { id: string; text: string; kind: string; appliesTo: string[] };

// Rules that apply to an experiment with these tags. [] in `appliesTo` means all.
export function rulesFor<R extends RuleForCheck>(rules: readonly R[], tags: readonly string[]): R[] {
  return rules.filter((r) => r.appliesTo.length === 0 || r.appliesTo.some((t) => tags.includes(t)));
}

// The rule that keeps this experiment in Ask mode, if any. An experiment can be
// stricter than the workspace (Ask when Auto is allowed), never looser.
export function forcedAsk<R extends RuleForCheck>(rules: readonly R[], tags: readonly string[]): R | null {
  return rulesFor(rules, tags).find((r) => r.kind === "force_ask") ?? null;
}

// Moving the decision date moves the experiment between running and ready for
// review. Decided experiments keep their status.
export function statusForDecisionDay(status: string, decisionDay: number, today: number): string {
  if (status !== "running" && status !== "ready_for_review") return status;
  return decisionDay <= today ? "ready_for_review" : "running";
}
