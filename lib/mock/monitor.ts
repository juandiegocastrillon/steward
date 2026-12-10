// Scripted Monitor alerts: on the days the scenario plants a problem, plus one
// template per injectable event kind, filled in with the experiment and the day.

import type { EventKind } from "../sim/scenario";
import type { MonitorEntry } from "./types";

export const MONITOR_SCRIPT: Record<string, MonitorEntry[]> = {
  "pricing-page": [
    {
      day: 9,
      severity: "critical",
      metric: "support_tickets",
      summary: "Billing tickets jumped to 25 today, about 4× the usual 6 a day, from customers on the new pricing page.",
      evidence: [
        "25 billing tickets on day 9; 6.1 a day on average over days 0 to 8",
        "Samples: “My invoice shows seats I don't have”, “Why was I charged per seat now?”",
        "Day 9 is when the first invoices under per-seat prices went out",
      ],
      steps: [
        "Read flag pricing_page_v3: 50% treatment",
        "Counted support tickets tagged to the experiment, by category and day",
        "Billing tickets: 25 today vs 6.1 a day on days 0 to 8",
        "Read 3 recent billing tickets: all about per-seat invoices",
        "Raised a critical alert on support tickets",
      ],
    },
  ],
  "search-index": [
    {
      day: 11,
      severity: "critical",
      metric: "latency_p95",
      summary: "Treatment p95 search latency is 544 ms today against 430 ms in control (+27%), right after an index deploy.",
      evidence: [
        "p95 latency on day 11: treatment 544 ms, control 430 ms",
        "Days 0 to 10: the two arms within 3% of each other",
        "Search success unchanged: 54.7% vs 54.4%, so the slowdown buys nothing",
      ],
      steps: [
        "Read flag search_index_v2: 50% treatment",
        "Recomputed p95 latency by arm from raw daily rows",
        "Treatment p95 544 ms vs control 430 ms today (+27%)",
        "Checked the days before: arms within 3% through day 10",
        "Raised a critical alert on p95 latency",
      ],
    },
  ],
  "dark-mode": [
    {
      day: 5,
      severity: "info",
      metric: "next_day_return",
      summary: "The result crossed p < 0.05 on day 5 of 14. Early crossings often fade; this is not a reason to launch.",
      evidence: [
        "Next-day return 41.7% vs 39.7% after 5 days (p = 0.008)",
        "Most of the gap comes from days 3 to 5 (+5.3, +2.9, +3.2 pts)",
        "The test is planned for 14 days; checking daily raises false positives",
      ],
      steps: [
        "Read flag dark_mode_default: 50% treatment",
        "Recomputed next-day return from raw daily rows",
        "Cumulative p = 0.008 on day 5 of 14",
        "Daily gaps: +5.3, +2.9 and +3.2 pts on days 3 to 5, small before",
        "Posted an info note: early significance, keep the test running",
      ],
    },
  ],
  "annual-banner": [
    {
      day: 7,
      severity: "warning",
      metric: "annual_upgrade",
      summary: "The banner's daily lead is fading: +3.1 pts on day 0, below zero on day 7. Looks like a novelty effect.",
      evidence: [
        "Daily treatment minus control: +3.1, +2.5, +1.5, +3.1, +1.0, −0.5, 0.0, −1.2 pts (days 0 to 7)",
        "Cumulative still ahead (9.4% vs 8.0%) because of the first days",
      ],
      steps: [
        "Read flag annual_discount_banner: 50% treatment",
        "Recomputed annual upgrades by day and arm",
        "Daily lead shrinking: +3.1 pts on day 0 to −1.2 pts on day 7",
        "Cumulative rate still ahead, carried by days 0 to 3",
        "Raised a warning: likely novelty",
      ],
    },
  ],
};

// One alert per injectable event kind, for a shock the scripts didn't plan.
export function eventTemplate(kind: EventKind, experimentName: string, flagKey: string, day: number): Omit<MonitorEntry, "day"> {
  const read = `Read flag ${flagKey}: 50% treatment`;
  switch (kind) {
    case "ticket_spike":
      return {
        severity: "warning",
        metric: "support_tickets",
        summary: `Bug tickets on ${experimentName} tripled from day ${day}.`,
        evidence: [`Bug tickets about 3× the usual daily count since day ${day}`, "Spike is in the treatment arm's support queue"],
        steps: [read, "Counted support tickets by category and day", `Bug tickets ×3 since day ${day}`, "Raised a warning on support tickets"],
      };
    case "latency_regression":
      return {
        severity: "critical",
        metric: "latency_p95",
        summary: `p95 latency on ${experimentName} is about 40% worse in treatment from day ${day}.`,
        evidence: [`Treatment p95 about 1.4× control since day ${day}`, "No change in control"],
        steps: [read, "Recomputed p95 latency by arm", `Treatment ×1.4 vs control since day ${day}`, "Raised a critical alert on p95 latency"],
      };
    case "segment_traffic_drop":
      return {
        severity: "warning",
        metric: "traffic",
        summary: `Traffic from 1-seat workspaces on ${experimentName} fell by more than half from day ${day}.`,
        evidence: [`1-seat workspace users about 40% of normal since day ${day}`, "The overall result now leans on larger workspaces"],
        steps: [read, "Counted exposed users by workspace size", `1-seat workspaces down about 60% since day ${day}`, "Raised a warning on traffic mix"],
      };
    case "tracking_bug":
      return {
        severity: "critical",
        metric: "tracking",
        summary: `About half of ${experimentName}'s conversions stopped being recorded from day ${day}. Results after that are unreliable.`,
        evidence: [`Conversion rate in both arms halved from day ${day} with no product change`, "Users exposed unchanged"],
        steps: [read, "Recomputed conversion rates by day", `Both arms' rates halved from day ${day}`, "Checked exposure counts: unchanged", "Raised a critical alert on tracking"],
      };
  }
}
