// Trust analytics: scoring live calls against the measured outcome, Claude's track
// record on the backtest by kind of experiment, and when to suggest Auto mode. Pure.

import { forcedAsk, type RuleForCheck } from "./experiments";
import { BACKTEST, type PastCall, type PastExperiment } from "./mock/backtest";
import type { MeasuredOutcome } from "./sim/scenario";

// The primary rate measured if the call was followed. A stopped or tweaked test
// keeps control's rate; an extend or ask keeps testing the treatment.
export function measuredFor(decision: string, outcome: Partial<MeasuredOutcome> | null | undefined): number | null {
  if (!outcome || outcome.control === undefined || outcome.treatment === undefined) return null;
  if (decision === "kill" || decision === "tweak") return outcome.control;
  if (decision === "launch_to_segment") return outcome.segmentLaunch ?? outcome.treatment;
  return outcome.treatment;
}

export const share = (n: number, d: number) => (d ? n / d : 0);

// ---- Track record ----

const correct = (e: PastExperiment, call: PastCall) => call === e.truth;

// What a call did, in ship / don't-ship terms, against what held up at 90 days.
export type Outcome = "stopped_bad" | "shipped_bad" | "held_back_good" | "shipped_good";

export function outcomeOf(claudeShips: boolean, shouldShip: boolean): Outcome {
  if (shouldShip) return claudeShips ? "shipped_good" : "held_back_good";
  return claudeShips ? "shipped_bad" : "stopped_bad";
}

export const pastOutcome = (e: PastExperiment) => outcomeOf(e.claude.call === "launch", e.truth === "launch");

// Claude's and the team's record on the backtest, and who was right when they disagreed.
export function recordOf(set: readonly PastExperiment[] = BACKTEST) {
  const disagreed = set.filter((e) => e.claude.call !== e.team.call);
  return {
    n: set.length,
    claudeRight: set.filter((e) => correct(e, e.claude.call)).length,
    teamRight: set.filter((e) => correct(e, e.team.call)).length,
    disagreed: disagreed.length,
    claudeWonDisagreements: disagreed.filter((e) => correct(e, e.claude.call)).length,
  };
}

// The backtest by kind of experiment (tag), most experiments first.
export function recordByTag(set: readonly PastExperiment[] = BACKTEST) {
  const tags = [...new Set(set.flatMap((e) => e.tags))];
  return tags
    .map((tag) => ({ tag, ...recordOf(set.filter((e) => e.tags.includes(tag))) }))
    .sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag));
}

// What the page suggests for a kind of experiment.
export type Verdict = "auto" | "rule" | "thin" | "ask";

export function verdictFor(tag: string, rules: readonly RuleForCheck[] = [], set: readonly PastExperiment[] = BACKTEST): Verdict {
  if (forcedAsk(rules, [tag])) return "rule";
  if (set.filter((e) => e.tags.includes(tag)).length < AUTO_MIN_EXPERIMENTS) return "thin";
  return autoSuggestion([tag], rules, set) ? "auto" : "ask";
}

// ---- Auto suggestion ----

export const AUTO_MIN_EXPERIMENTS = 5;
export const AUTO_MIN_SHARE = 0.8;

// Suggest Auto when Claude was right on at least 80% of at least 5 past experiments
// sharing a tag with this one, and no workspace rule forces Ask.
export function autoSuggestion(tags: readonly string[], rules: readonly RuleForCheck[] = [], set: readonly PastExperiment[] = BACKTEST) {
  if (forcedAsk(rules, tags)) return null;
  const similar = set.filter((e) => e.tags.some((t) => tags.includes(t)));
  const right = similar.filter((e) => correct(e, e.claude.call)).length;
  if (similar.length < AUTO_MIN_EXPERIMENTS || right / similar.length < AUTO_MIN_SHARE) return null;
  return { right, of: similar.length };
}

// The proposal's kill line: if the team overrides more than this, Claude isn't earning trust.
export const OVERRIDE_KILL_LINE = 0.3;
