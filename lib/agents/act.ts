// When Claude may apply its own call, and what a call does to the simulated flag.
// Pure: lib/agents/run.ts reads the rows and writes the result. The checks run in
// code, never in a script, so a script can't grant itself permission.

import { forcedAsk, type AutoPermissions, type RuleForCheck } from "../experiments";
import type { Check, Decision } from "../mock/types";

export type ActContext = {
  mode: string; // ask | auto
  autoPermissions: AutoPermissions;
  threshold: number;
  tags: string[];
  rules: RuleForCheck[];
  status: string;
  decisionDay: number;
  today: number;
};

export type Call = { decision: Decision; confidence: number; segment: string | null };

const PERMISSION: Partial<Record<Decision, keyof Omit<AutoPermissions, "max_launch_pct">>> = {
  launch: "may_launch",
  launch_to_segment: "may_launch",
  kill: "may_stop",
  extend: "may_extend",
};

const DECIDABLE = ["running", "ready_for_review"];

// May Claude apply this call on its own? `reason` says why not, for the screen.
export function mayAct(ctx: ActContext, call: Call): { ok: true } | { ok: false; reason: string } {
  if (!DECIDABLE.includes(ctx.status)) return { ok: false, reason: "The experiment is already decided." };
  const rule = forcedAsk(ctx.rules, ctx.tags);
  if (rule) return { ok: false, reason: `Workspace rule: ${rule.text}.` };
  if (ctx.mode !== "auto") return { ok: false, reason: "Ask mode: a person decides." };
  if (ctx.today < ctx.decisionDay) return { ok: false, reason: "Before the decision date the test keeps running." };
  if (call.decision === "ask") return { ok: false, reason: "Claude asked for a person's call." };
  const perm = PERMISSION[call.decision];
  if (!perm) return { ok: false, reason: `Auto mode can't ${call.decision}; a person decides.` };
  if (!ctx.autoPermissions[perm]) return { ok: false, reason: `Auto mode isn't allowed to ${call.decision.replaceAll("_", " ")} here.` };
  if (call.confidence < ctx.threshold) {
    return {
      ok: false,
      reason: `Confidence ${Math.round(call.confidence * 100)}% is below the ${Math.round(ctx.threshold * 100)}% threshold.`,
    };
  }
  return { ok: true };
}

export type Effect = {
  status: string;
  rolloutPct?: number;
  variants?: { key: string; weight: number; segment?: string }[];
  decisionDay?: number;
};

export const EXTEND_DAYS = 7;

// What a call does once applied, by Claude (limited to `maxLaunchPct`) or a person.
// null: nothing to change (an early extend, or ask).
export function effectOf(ctx: Pick<ActContext, "decisionDay" | "today">, call: Call, maxLaunchPct = 100): Effect | null {
  switch (call.decision) {
    case "launch":
      return {
        status: "launched",
        rolloutPct: maxLaunchPct,
        variants: [
          { key: "control", weight: 100 - maxLaunchPct },
          { key: "treatment", weight: maxLaunchPct },
        ],
      };
    case "launch_to_segment":
      return {
        status: "launched_to_segment",
        rolloutPct: maxLaunchPct,
        variants: [{ key: "treatment", weight: maxLaunchPct, segment: call.segment ?? undefined }],
      };
    case "kill":
      return { status: "killed", rolloutPct: 0, variants: [{ key: "control", weight: 100 }] };
    case "tweak":
      return { status: "tweaking", rolloutPct: 0, variants: [{ key: "control", weight: 100 }] };
    case "extend":
      if (ctx.today < ctx.decisionDay) return null;
      return { status: "running", decisionDay: Math.max(ctx.decisionDay, ctx.today) + EXTEND_DAYS };
    case "ask":
      return null;
  }
}

// The rule layer of a recommendation's checks, computed from the settings and the
// workspace rules (the scripts add their own judgment calls, such as "No dark patterns").
export function ruleChecks(ctx: ActContext, call: Call, whoToAsk: string): Check[] {
  const checks: Check[] = [];
  const rule = forcedAsk(ctx.rules, ctx.tags);
  if (rule) checks.push({ name: rule.text, status: "warn", detail: `Ask mode required${whoToAsk ? `: waits for ${whoToAsk}` : ""}` });
  const act = mayAct(ctx, call);
  checks.push(
    act.ok
      ? { name: "Auto permissions", status: "pass", detail: "Within this experiment's Auto limits: Claude applies it" }
      : { name: "Auto permissions", status: "warn", detail: `${act.reason}${whoToAsk ? ` Waits for ${whoToAsk}.` : ""}` },
  );
  return checks;
}
