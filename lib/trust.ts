// Trust analytics: scoring live calls against the measured outcome, the backtest's
// headline numbers, calibration, and when to suggest Auto mode. Pure.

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

// ---- Backtest ----

const correct = (e: PastExperiment, call: PastCall) => call === e.truth;

export type MethodStats = {
  launches: number;
  reversed: number; // launched, then rolled back: truth was kill
  goodLaunches: number;
  blockedGood: number; // false alarms: said no to a launch that held up
};

function methodStats(call: (e: PastExperiment) => PastCall, set = BACKTEST): MethodStats {
  const launched = set.filter((e) => call(e) === "launch");
  const good = set.filter((e) => e.truth === "launch");
  return {
    launches: launched.length,
    reversed: launched.filter((e) => e.truth === "kill").length,
    goodLaunches: good.length,
    blockedGood: good.filter((e) => call(e) !== "launch").length,
  };
}

// Mean of (confidence − right)²: lower is better calibrated.
function brier(rows: { confidence: number; right: boolean }[]) {
  return rows.reduce((a, r) => a + (r.confidence - (r.right ? 1 : 0)) ** 2, 0) / (rows.length || 1);
}

export function backtestSummary(set = BACKTEST) {
  const claudeRight = set.filter((e) => correct(e, e.claude.call)).length;
  const teamRight = set.filter((e) => correct(e, e.team.call)).length;
  const p05Right = set.filter((e) => correct(e, e.p05)).length;
  const mae = (pred: (e: PastExperiment) => number) =>
    set.reduce((a, e) => a + Math.abs(pred(e) - e.measured90d), 0) / set.length;
  const p05 = methodStats((e) => e.p05, set);
  return {
    n: set.length,
    claude: {
      right: claudeRight,
      mae: mae((e) => e.claude.predicted),
      withinInterval: set.filter((e) => e.measured90d >= e.claude.low && e.measured90d <= e.claude.high).length,
      brier: brier(set.map((e) => ({ confidence: e.claude.confidence, right: correct(e, e.claude.call) }))),
      ...methodStats((e) => e.claude.call, set),
      // Of the launches p<0.05 approved that were later rolled back, how many Claude would have stopped.
      caught: set.filter((e) => e.p05 === "launch" && e.truth === "kill" && e.claude.call === "kill").length,
    },
    team: {
      right: teamRight,
      mae: mae((e) => e.team.predicted),
      brier: brier(set.map((e) => ({ confidence: e.team.confidence, right: correct(e, e.team.call) }))),
    },
    p05: { right: p05Right, ...p05 },
    // The base rate: share of p<0.05 launches later rolled back.
    reversalBaseRate: share(p05.reversed, p05.launches),
  };
}

// ---- Calibration ----

export const BUCKETS = [
  { low: 0.5, high: 0.65, label: "50–64%" },
  { low: 0.65, high: 0.8, label: "65–79%" },
  { low: 0.8, high: 1.01, label: "80–100%" },
];

export type CalibrationPoint = { label: string; confidence: number; right: number; n: number };

// Calls grouped by stated confidence: the mean confidence against the share right.
export function calibration(calls: { confidence: number; right: boolean }[]): CalibrationPoint[] {
  return BUCKETS.map((b) => {
    const inB = calls.filter((c) => c.confidence >= b.low && c.confidence < b.high);
    return {
      label: b.label,
      confidence: inB.reduce((a, c) => a + c.confidence, 0) / (inB.length || 1),
      right: share(inB.filter((c) => c.right).length, inB.length),
      n: inB.length,
    };
  }).filter((p) => p.n > 0);
}

export const backtestCalls = (who: "claude" | "team", set = BACKTEST) =>
  set.map((e) => ({ confidence: e[who].confidence, right: correct(e, e[who].call) }));

// ---- Auto suggestion ----

export const AUTO_MIN_EXPERIMENTS = 5;
export const AUTO_MIN_SHARE = 0.8;

// Suggest Auto when Claude was right on at least 80% of at least 5 past experiments
// sharing a tag with this one, and no workspace rule forces Ask.
export function autoSuggestion(tags: readonly string[], rules: readonly RuleForCheck[] = [], set = BACKTEST) {
  if (forcedAsk(rules, tags)) return null;
  const similar = set.filter((e) => e.tags.some((t) => tags.includes(t)));
  const right = similar.filter((e) => correct(e, e.claude.call)).length;
  if (similar.length < AUTO_MIN_EXPERIMENTS || right / similar.length < AUTO_MIN_SHARE) return null;
  return { right, of: similar.length };
}

// The proposal's kill line: if the team overrides more than this, Claude isn't earning trust.
export const OVERRIDE_KILL_LINE = 0.3;
