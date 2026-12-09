// Human labels and number formats for the screens.

import { SEGMENT_LABELS, type Segment } from "./sim/scenario";

export const METRIC_LABELS: Record<string, string> = {
  activation: "Activation",
  annual_upgrade: "Annual plan upgrades",
  weekly_note_revisit: "Weekly note revisits",
  paid_conversion: "Trial to paid",
  search_success: "Search success",
  next_day_return: "Next-day return",
  support_tickets: "Support tickets",
  latency_p95: "p95 latency",
  revenue: "Revenue per user",
};

// What each primary metric's rate counts. All six are rates over the users the test
// has exposed: the aggregate a goal is set on.
export const METRIC_DEFINITIONS: Record<string, string> = {
  activation: "Share of new workspaces that create and share a first note in week one",
  annual_upgrade: "Share of monthly customers who switch to an annual plan",
  weekly_note_revisit: "Share of users who reopen a note they wrote in the past week",
  paid_conversion: "Share of trials that convert to paid",
  search_success: "Share of searches that end in an opened note",
  next_day_return: "Share of new users who come back the next day",
};

export const metricDefinition = (m: string) => METRIC_DEFINITIONS[m] ?? metricLabel(m);

export const STATUS_LABELS: Record<string, string> = {
  running: "Running",
  ready_for_review: "Ready for a decision",
  launched: "Launched",
  launched_to_segment: "Launched to a segment",
  killed: "Stopped",
  extended: "Extended",
  tweaking: "Sent back for a tweak",
};

const SEGMENT_SHORT: Record<string, string> = {
  solo: "1-seat workspaces",
  team_2_9: "2–9 seat workspaces",
  team_10_plus: "10+ seat workspaces",
};

export const DECISION_LABELS: Record<string, string> = {
  launch: "Launch",
  launch_to_segment: "Launch to one segment",
  extend: "Extend",
  tweak: "Tweak and rerun",
  kill: "Stop",
  ask: "Ask the team",
};

// "Launch to Workspace size: 10+ seats", "Stop", ...
export function decisionLabel(decision: string, segment?: string | null): string {
  if (decision === "launch_to_segment" && segment) return `Launch to ${SEGMENT_SHORT[segment] ?? segmentLabel(segment)} only`;
  return DECISION_LABELS[decision] ?? decision;
}

export const TICKET_LABELS: Record<string, string> = {
  billing: "Billing",
  bug: "Bug",
  performance: "Performance",
  how_to: "How-to",
};

export const EVENT_LABELS: Record<string, string> = {
  ticket_spike: "Ticket spike (bug tickets ×3)",
  latency_regression: "Latency regression (p95 ×1.4)",
  segment_traffic_drop: "Traffic drop in 1-seat workspaces",
  tracking_bug: "Tracking bug (half of conversions lost)",
};

export const SEVERITY_LABELS: Record<string, string> = { info: "Note", warning: "Warning", critical: "Critical" };

export const metricLabel = (m: string) => METRIC_LABELS[m] ?? m.replaceAll("_", " ");
export const statusLabel = (s: string) => STATUS_LABELS[s] ?? s.replaceAll("_", " ");
export const segmentLabel = (s: string) =>
  s === "all" ? "All users" : (SEGMENT_LABELS[s as Segment] ?? s);

// +3.1% (relative lift)
export function pct(x: number, digits = 1): string {
  const v = (x * 100).toFixed(digits);
  return `${x > 0 ? "+" : x < 0 ? "−" : ""}${v.replace("-", "")}%`;
}

// +0.7 pts (an absolute difference between two rates)
export function points(x: number, digits = 1): string {
  const v = Math.abs(x * 100).toFixed(digits);
  return `${x > 0 ? "+" : x < 0 ? "−" : ""}${v} pts`;
}

// 31.2% (a rate)
export const rate = (x: number, digits = 1) => `${(x * 100).toFixed(digits)}%`;

export function pValue(p: number): string {
  if (p < 0.001) return "p < 0.001";
  // Three decimals near 0.05, so a rounded "0.05" never hides which side of the line it is on.
  return `p = ${p < 0.1 ? p.toFixed(3) : p.toFixed(2)}`;
}

export const SIGNIFICANCE = 0.05;

// "Wed, Mar 11 2026" from "2026-03-11"
export function longDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const wd = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
  const md = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${wd}, ${md} ${d.getUTCFullYear()}`;
}

export function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export const integer = (n: number) => Math.round(n).toLocaleString("en-US");
