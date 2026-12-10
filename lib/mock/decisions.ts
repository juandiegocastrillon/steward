// Scripted decision-agent recommendations. For each experiment, entries keyed by
// the first day they apply: the script used is the latest one whose day is at or
// before today. Numbers come from the fixed seed (see `pnpm sim:check`).
//
// The scripts are honest: on the decision date 5 of the 6 calls match the planted
// truth. The miss (Annual plan discount banner, a tweak) is a low-confidence call,
// so the track record and the Audit have something real to show.

import type { Check, DecisionEntry } from "./types";

const pass = (name: string, detail: string): Check => ({ name, status: "pass", detail });
const warn = (name: string, detail: string): Check => ({ name, status: "warn", detail });
const fail = (name: string, detail: string): Check => ({ name, status: "fail", detail });

const noDarkPatterns = pass("No dark patterns", "Nothing in the change confuses or traps customers");
const early = (day: number) => warn("Decision date", `Day ${day} of 14: too early to call`);
const peeking = (p: string) => warn("Peeking", `${p} before the planned end; early p-values swing`);

export const DECISION_SCRIPT: Record<string, DecisionEntry[]> = {
  "onboarding-checklist": [
    {
      day: 4,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.31,
      predicted_low: 0.301,
      predicted_high: 0.319,
      confidence: 0.72,
      checks: {
        rules: [early(4), noDarkPatterns],
        traps: [peeking("p = 0.030 on day 4"), pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [pass("Support tickets", "Flat in both arms"), pass("p95 latency", "380 ms in both arms")],
      },
      rationale:
        "Activation leads 30.9% to 29.4% after 4 days (p = 0.030), but no full week has passed and the planned end is day 14. Keep it running.",
      evidence: ["Activation 30.9% (29.9% to 31.9%) vs 29.4% control, 8,611 treatment workspaces", "Same direction in all three workspace sizes"],
      risks: ["Early leads often shrink once a weekend is in the data"],
      what_would_change_my_mind: "A lead that holds through the first weekend at a similar size.",
      steps: [
        "Read flag onboarding_checklist_v2: 50% treatment",
        "Recomputed activation from raw daily rows: 30.9% vs 29.4%",
        "Checked the plan: day 4 of 14",
        "Checked guardrails: tickets and p95 latency flat",
        "Call: extend to the decision date",
      ],
    },
    {
      day: 14,
      decision: "launch",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.311,
      predicted_low: 0.304,
      predicted_high: 0.317,
      confidence: 0.88,
      checks: {
        rules: [pass("Decision date", "Day 14 of 14"), noDarkPatterns],
        traps: [
          pass("Peeking", "Lead held at the same size on days 4, 9 and 14"),
          pass("Novelty", "Daily lead steady across both weeks"),
          pass("Segments", "Same direction in all three workspace sizes"),
          pass("Sample ratio", "Split is 50/50 as planned"),
        ],
        outside: [pass("Support tickets", "Flat in both arms"), pass("p95 latency", "376 ms vs 379 ms")],
      },
      rationale:
        "A clean win. Activation is 30.9% against 29.4% in control over two full weeks (p < 0.001), the lead held at the same size all along, and no guardrail moved. It likely lands just short of the 31.5% target, but it is a real gain.",
      evidence: [
        "Activation 30.9% (30.3% to 31.5%) vs 29.4% control, 22,315 treatment workspaces, p < 0.001",
        "Cumulative treatment rate 30.9% on day 4, 31.0% on day 9, 30.9% on day 14",
        "Tickets and p95 latency flat",
      ],
      risks: ["The 90-day rate probably ends just below the 31.5% target (31.1% predicted)"],
      what_would_change_my_mind: "Activation in the second cohort week falling back toward control, or onboarding tickets rising after launch.",
      steps: [
        "Read flag onboarding_checklist_v2: 50% treatment",
        "Recomputed activation from raw daily rows: 30.9% vs 29.4%",
        "Checked the running result on days 4, 9 and 14: steady",
        "Split by workspace size: up in all three",
        "Checked guardrails: tickets and p95 latency flat",
        "Predicted 90-day activation: 31.1% (30.4% to 31.7%)",
        "Call: launch, confidence 0.88",
      ],
    },
  ],

  "annual-banner": [
    {
      day: 4,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.086,
      predicted_low: 0.079,
      predicted_high: 0.094,
      confidence: 0.7,
      checks: {
        rules: [early(4), noDarkPatterns],
        traps: [peeking("p < 0.001 on day 4"), warn("Novelty", "Daily lead shrinking: +3.1, +2.5, +1.5 pts on days 0 to 2")],
        outside: [pass("Revenue per user", "Too early to see the discount's cost"), pass("Support tickets", "Billing tickets normal")],
      },
      rationale:
        "Upgrades are 10.1% against 7.9% in control, but most of that comes from the first two days. A banner that wins most on day 0 is often novelty. Keep it running to see where it settles.",
      evidence: ["Annual upgrades 10.1% (9.5% to 10.8%) vs 7.9% control after 4 days", "Daily lead +3.1 pts on day 0, +1.0 pts on day 4"],
      risks: ["Every annual plan sold through the banner carries a 20% discount"],
      what_would_change_my_mind: "A daily lead that stops shrinking and holds above +1 pt in the second week.",
      steps: [
        "Read flag annual_discount_banner: 50% treatment",
        "Recomputed annual upgrades by day: 10.1% vs 7.9%",
        "Daily lead shrinking from +3.1 pts on day 0",
        "Checked revenue per user: discount cost not visible yet",
        "Call: extend to the decision date",
      ],
    },
    {
      day: 14,
      decision: "tweak",
      segment: null,
      tweak: "Show a 10% discount only at renewal, when monthly customers are already deciding",
      predicted_rate_90d: 0.084,
      predicted_low: 0.078,
      predicted_high: 0.091,
      confidence: 0.58,
      checks: {
        rules: [pass("Decision date", "Day 14 of 14"), noDarkPatterns],
        traps: [
          warn("Novelty", "Daily lead near zero or below since day 5"),
          pass("Peeking", "Read at the planned end"),
          pass("Sample ratio", "Split is 50/50 as planned"),
        ],
        outside: [warn("Revenue per user", "The 20% discount applies to every banner upgrade"), pass("Support tickets", "Billing tickets normal")],
      },
      rationale:
        "The cumulative rate is still ahead (8.7% vs 8.0%, p = 0.014), but the daily lead has been about zero since day 5, so the banner as built is mostly novelty. A smaller discount shown at renewal might keep a real part of the lift at less cost. I'm not sure: it's a new test, not a launch.",
      evidence: [
        "Annual upgrades 8.7% (8.3% to 9.1%) vs 8.0% control over 14 days, p = 0.014",
        "Daily lead: +3.1 pts on day 0, −0.4 pts on day 14",
      ],
      risks: ["A tweak spends another two weeks on an idea that may be pure novelty", "Discounted annual plans lower revenue per customer"],
      what_would_change_my_mind: "Upgrades in the second week sitting at control's rate in every workspace size: then stop it rather than tweak.",
      steps: [
        "Read flag annual_discount_banner: 50% treatment",
        "Recomputed annual upgrades: 8.7% vs 8.0% cumulative",
        "Daily lead about zero since day 5",
        "Checked revenue per user: discount cost on every upgrade",
        "Predicted 90-day upgrades: 8.4% (7.8% to 9.1%)",
        "Call: tweak, confidence 0.58",
      ],
    },
  ],

  "ai-summary": [
    {
      day: 4,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.25,
      predicted_low: 0.242,
      predicted_high: 0.258,
      confidence: 0.66,
      checks: {
        rules: [early(4), noDarkPatterns],
        traps: [warn("Segments", "10+ seat workspaces lean up (27.2% vs 25.5%) but p = 0.13"), pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [pass("p95 latency", "650 ms in both arms"), pass("Support tickets", "Flat")],
      },
      rationale:
        "Flat overall so far (24.9% vs 25.4%, p = 0.36), with a hint that large workspaces like it and small ones don't. Too early to tell which.",
      evidence: ["Weekly note revisits 24.9% vs 25.4% control after 4 days", "10+ seats 27.2% vs 25.5%; 1 seat 24.2% vs 25.2%"],
      risks: ["Splitting by segment this early invites false findings"],
      what_would_change_my_mind: "The 10+ seat gap holding with p < 0.01 by the decision date.",
      steps: [
        "Read flag ai_summary_button: 50% treatment",
        "Recomputed weekly note revisits: 24.9% vs 25.4%",
        "Split by workspace size: 10+ seats up, smaller down",
        "Checked p95 latency and tickets: flat",
        "Call: extend to the decision date",
      ],
    },
    {
      day: 14,
      decision: "launch_to_segment",
      segment: "team_10_plus",
      tweak: null,
      predicted_rate_90d: 0.255,
      predicted_low: 0.251,
      predicted_high: 0.26,
      confidence: 0.81,
      checks: {
        rules: [pass("Decision date", "Day 14 of 14"), noDarkPatterns],
        traps: [
          warn("Segments", "Flat overall hides +3.2 pts in 10+ seat workspaces and −1.3 pts in 1-seat ones"),
          pass("Peeking", "Read at the planned end"),
          pass("Sample ratio", "Split is 50/50 as planned"),
        ],
        outside: [pass("p95 latency", "647 ms vs 643 ms"), pass("Support tickets", "Flat")],
      },
      rationale:
        "Overall it is flat (24.7% vs 24.8%), but that hides two real effects: 10+ seat workspaces revisit more (27.5% vs 24.3%, p < 0.001) and 1-seat workspaces less (23.6% vs 24.9%, p = 0.010). Give the button to 10+ seat workspaces only.",
      evidence: [
        "10+ seats: 27.5% vs 24.3%, p < 0.001",
        "1 seat: 23.6% vs 24.9%, p = 0.010; 2 to 9 seats: 24.1% vs 24.9%, p = 0.17",
        "All users: 24.7% vs 24.8%, p = 0.87",
      ],
      risks: ["Workspaces that grow past 10 seats will see the button appear"],
      what_would_change_my_mind: "The 10+ seat gain shrinking in a second test that targets them alone.",
      steps: [
        "Read flag ai_summary_button: 50% treatment",
        "Recomputed weekly note revisits: flat overall",
        "Split by workspace size: +3.2 pts at 10+ seats, −1.3 pts at 1 seat",
        "Checked p95 latency and tickets: flat",
        "Predicted 90-day revisits with the button at 10+ seats only: 25.5% (25.1% to 26.0%)",
        "Call: launch to 10+ seat workspaces, confidence 0.81",
      ],
    },
  ],

  "pricing-page": [
    {
      day: 4,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.066,
      predicted_low: 0.061,
      predicted_high: 0.071,
      confidence: 0.7,
      checks: {
        rules: [early(4), noDarkPatterns],
        traps: [peeking("p = 0.003 on day 4"), pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [pass("Support tickets", "Billing tickets normal so far"), warn("Invoices", "No customer has had a per-seat invoice yet")],
      },
      rationale:
        "Trial to paid is 6.9% against 6.0% (p = 0.003), but no new customer has seen a per-seat invoice yet. Wait for the first billing cycle.",
      evidence: ["Trial to paid 6.9% (6.5% to 7.4%) vs 6.0% control after 4 days", "First per-seat invoices go out on day 9"],
      risks: ["A pricing change can win at checkout and lose at the first invoice"],
      what_would_change_my_mind: "Billing tickets staying flat after the first invoices.",
      steps: [
        "Read flag pricing_page_v3: 50% treatment",
        "Recomputed trial to paid: 6.9% vs 6.0%",
        "Checked billing tickets: normal so far",
        "First invoices under the new prices are due on day 9",
        "Call: extend to the decision date",
      ],
    },
    {
      day: 9,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.063,
      predicted_low: 0.058,
      predicted_high: 0.069,
      confidence: 0.62,
      checks: {
        rules: [early(9), warn("No dark patterns", "Customers say invoices don't match the page")],
        traps: [pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [fail("Support tickets", "25 billing tickets today vs 6 a day before"), warn("Invoices", "First per-seat invoices went out today")],
      },
      rationale:
        "Conversion is still up (6.8% vs 6.1%), but billing tickets quadrupled today as the first per-seat invoices went out. Keep watching before the decision date.",
      evidence: ["Trial to paid 6.8% vs 6.1%", "25 billing tickets on day 9 vs 6.1 a day before", "“My invoice shows seats I don't have”"],
      risks: ["Confused new customers may churn after their first invoice"],
      what_would_change_my_mind: "Billing tickets back to normal within two or three days.",
      steps: [
        "Read flag pricing_page_v3: 50% treatment",
        "Recomputed trial to paid: 6.8% vs 6.1%",
        "Billing tickets 25 today vs 6.1 a day before",
        "Read billing ticket samples: per-seat invoice confusion",
        "Call: extend and watch tickets",
      ],
    },
    {
      day: 14,
      decision: "kill",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.06,
      predicted_low: 0.056,
      predicted_high: 0.064,
      confidence: 0.82,
      checks: {
        rules: [
          pass("Decision date", "Day 14 of 14"),
          fail("No dark patterns", "Invoices show seats customers don't have"),
        ],
        traps: [pass("Peeking", "Read at the planned end"), pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [fail("Support tickets", "Billing tickets about 3× normal since day 9"), warn("Revenue per user", "Up now; at risk from churn")],
      },
      rationale:
        "More trials convert (6.7% vs 6.1%, p = 0.002), but since the first per-seat invoices went out on day 9 billing tickets have run at about three times normal, and customers say their invoices don't match the page. New customers confused by their first bill churn, so we predict the paid rate kept at 90 days falls back to control's. Stop it and fix the invoices first.",
      evidence: [
        "Trial to paid 6.7% (6.4% to 6.9%) vs 6.1% control, p = 0.002",
        "Billing tickets: 6.1 a day on days 0 to 8, 17.5 a day on days 9 to 14",
        "“Invoice total doesn't match the pricing page”",
      ],
      risks: ["Stopping gives up a real lift at checkout; a fixed invoice might keep it"],
      what_would_change_my_mind: "Billing tickets back to normal and no rise in first-month cancellations among treatment customers.",
      steps: [
        "Read flag pricing_page_v3: 50% treatment",
        "Recomputed trial to paid: 6.7% vs 6.1%",
        "Billing tickets 17.5 a day since day 9, 6.1 before",
        "Read billing ticket samples: per-seat invoice confusion",
        "Checked workspace rules: pricing changes need a person's OK",
        "Predicted 90-day paid rate after churn: 6.0% (5.6% to 6.4%)",
        "Call: stop, confidence 0.82",
      ],
    },
  ],

  "search-index": [
    {
      day: 4,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.549,
      predicted_low: 0.54,
      predicted_high: 0.558,
      confidence: 0.7,
      checks: {
        rules: [early(4), noDarkPatterns],
        traps: [pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [pass("p95 latency", "419 ms vs 422 ms"), pass("Support tickets", "Flat")],
      },
      rationale: "Search success is flat so far (54.7% vs 55.0%, p = 0.68). Keep it running to the decision date.",
      evidence: ["Search success 54.7% (53.6% to 55.8%) vs 55.0% control after 4 days", "p95 latency equal in both arms"],
      risks: ["A new index can slow down as it grows"],
      what_would_change_my_mind: "A lift above +1 pt by the decision date.",
      steps: [
        "Read flag search_index_v2: 50% treatment",
        "Recomputed search success: 54.7% vs 55.0%",
        "Checked p95 latency: equal",
        "Call: extend to the decision date",
      ],
    },
    {
      day: 11,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.545,
      predicted_low: 0.536,
      predicted_high: 0.554,
      confidence: 0.75,
      checks: {
        rules: [early(11), noDarkPatterns],
        traps: [pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [fail("p95 latency", "544 ms vs 430 ms today, after an index deploy"), pass("Support tickets", "Flat so far")],
      },
      rationale:
        "p95 latency jumped 27% in treatment today after an index shard rebalance, and search success is still flat (54.7% vs 54.4%). Unless the deploy is rolled back, this heads for a stop.",
      evidence: ["p95 latency 544 ms vs 430 ms on day 11", "Search success 54.7% vs 54.4%, p = 0.56"],
      risks: ["Slower search for half of users until the decision date"],
      what_would_change_my_mind: "Latency back within 5% of control in the next two days.",
      steps: [
        "Read flag search_index_v2: 50% treatment",
        "Recomputed p95 latency: 544 ms vs 430 ms",
        "Recomputed search success: flat",
        "Call: extend, but expect to stop",
      ],
    },
    {
      day: 14,
      decision: "kill",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.544,
      predicted_low: 0.537,
      predicted_high: 0.551,
      confidence: 0.86,
      checks: {
        rules: [pass("Decision date", "Day 14 of 14"), noDarkPatterns],
        traps: [pass("Peeking", "Read at the planned end"), pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [fail("p95 latency", "541 ms vs 434 ms since day 11 (+25%)"), pass("Support tickets", "Flat")],
      },
      rationale:
        "Search success never moved (54.4% vs 54.4%, p = 0.92), and since the day-11 deploy treatment is 25% slower at p95. There's nothing to gain and a real cost. Stop it and roll back.",
      evidence: ["Search success 54.4% (53.7% to 55.1%) vs 54.4% control, p = 0.92", "p95 latency 541 ms vs 434 ms since day 11"],
      risks: ["A rebuilt index might do better; that is a new test"],
      what_would_change_my_mind: "A fixed index with latency back to control and a lift in success.",
      steps: [
        "Read flag search_index_v2: 50% treatment",
        "Recomputed search success: 54.4% vs 54.4%",
        "p95 latency +25% since day 11",
        "Predicted 90-day search success: 54.4% (53.7% to 55.1%)",
        "Call: stop, confidence 0.86",
      ],
    },
  ],

  "dark-mode": [
    {
      day: 4,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.403,
      predicted_low: 0.392,
      predicted_high: 0.414,
      confidence: 0.7,
      checks: {
        rules: [early(4), noDarkPatterns],
        traps: [peeking("p = 0.018 on day 4"), pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [pass("Support tickets", "Flat")],
      },
      rationale: "Next-day return leads 41.9% to 40.0% (p = 0.018) after 4 days, almost all of it from day 3. Too early to call.",
      evidence: ["Next-day return 41.9% (40.8% to 43.0%) vs 40.0% control", "Daily gap +5.3 pts on day 3, under +2 pts on the other days"],
      risks: ["A theme default rarely changes whether people come back"],
      what_would_change_my_mind: "A steady daily gap through the second week.",
      steps: [
        "Read flag dark_mode_default: 50% treatment",
        "Recomputed next-day return: 41.9% vs 40.0%",
        "Most of the gap is one day",
        "Call: extend to the decision date",
      ],
    },
    {
      day: 5,
      decision: "extend",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.402,
      predicted_low: 0.392,
      predicted_high: 0.413,
      confidence: 0.78,
      checks: {
        rules: [early(5), noDarkPatterns],
        traps: [fail("Peeking", "p = 0.008 after 5 days of a 14-day test"), pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [pass("Support tickets", "Flat")],
      },
      rationale:
        "p < 0.05 after 5 days of a 14-day test is peeking: if you check every day, a flat test crosses the line by luck far more often than 5% of the time. The gap comes from three days. Keep it running.",
      evidence: ["Next-day return 41.7% vs 39.7%, p = 0.008", "Daily gaps +5.3, +2.9, +3.2 pts on days 3 to 5"],
      risks: ["Launching now would ship a change on a lucky streak"],
      what_would_change_my_mind: "The gap holding at the same size on the decision date.",
      steps: [
        "Read flag dark_mode_default: 50% treatment",
        "Recomputed next-day return: 41.7% vs 39.7%, p = 0.008",
        "Checked the plan: day 5 of 14",
        "Gap carried by days 3 to 5",
        "Call: extend, this is peeking",
      ],
    },
    {
      day: 14,
      decision: "kill",
      segment: null,
      tweak: null,
      predicted_rate_90d: 0.4,
      predicted_low: 0.393,
      predicted_high: 0.407,
      confidence: 0.84,
      checks: {
        rules: [pass("Decision date", "Day 14 of 14"), noDarkPatterns],
        traps: [pass("Peeking", "Early crossing on day 5 faded, as expected"), pass("Sample ratio", "Split is 50/50 as planned")],
        outside: [pass("Support tickets", "Flat")],
      },
      rationale:
        "No effect. Next-day return is 39.9% against 40.0% (p = 0.81). The early lead on days 3 to 5 faded as data piled up. Stop it; dark mode stays a setting, not the default.",
      evidence: ["Next-day return 39.9% (39.2% to 40.6%) vs 40.0% control, p = 0.81", "Cumulative p: 0.008 on day 5, 0.16 on day 7, 0.81 on day 14"],
      risks: ["None worth keeping the test for"],
      what_would_change_my_mind: "A lift in a segment the test wasn't powered to see, such as mobile users.",
      steps: [
        "Read flag dark_mode_default: 50% treatment",
        "Recomputed next-day return: 39.9% vs 40.0%",
        "The day-5 crossing faded by day 7",
        "Predicted 90-day next-day return: 40.0% (39.3% to 40.7%)",
        "Call: stop, confidence 0.84",
      ],
    },
  ],
};

// The script that applies on `day`: the latest entry at or before it, or null.
export function decisionFor(experimentId: string, day: number): DecisionEntry | null {
  const entries = DECISION_SCRIPT[experimentId] ?? [];
  let found: DecisionEntry | null = null;
  for (const e of entries) if (e.day <= day && (!found || e.day > found.day)) found = e;
  return found;
}
