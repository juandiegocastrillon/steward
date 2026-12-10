// The "Fieldnote" world: a fictional B2B note-taking SaaS with about 40,000 weekly
// actives, running 6 experiments, each with a planted truth. Everything here is
// data; lib/sim/generate.ts turns it into daily rows.
//
// Segments are kinds of customer, not internal teams: each user belongs to a
// customer workspace, segmented by its size in seats. Every user is randomized
// into control or treatment whatever their segment.
//
// Effects are relative lifts on the primary metric's rate: +0.04 turns 30.0% into 31.2%.

export const SEED_VERSION = 1;

// A new world opens on this day, so charts aren't empty.
export const START_DAY = 4;

export const SEGMENTS = ["solo", "team_2_9", "team_10_plus"] as const;
export type Segment = (typeof SEGMENTS)[number];
export const SEGMENT_LABELS: Record<Segment, string> = {
  solo: "Workspace size: 1 seat",
  team_2_9: "Workspace size: 2–9 seats",
  team_10_plus: "Workspace size: 10+ seats",
};

export const ARMS = ["control", "treatment"] as const;
export type Arm = (typeof ARMS)[number];

export const TICKET_CATEGORIES = ["billing", "bug", "performance", "how_to"] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const EVENT_KINDS = [
  "ticket_spike",
  "latency_regression",
  "segment_traffic_drop",
  "tracking_bug",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export type ScenarioEvent = {
  dayOffset: number;
  kind: EventKind;
  experimentId: string;
  payload: Record<string, unknown>;
};

export type MeasuredOutcome = { control: number; treatment: number; segmentLaunch?: number };

export type ExperimentSpec = {
  id: string;
  name: string;
  hypothesis: string;
  primaryMetric: string;
  // The hypothesis's goal as hard numbers, set before the test (not the hidden truth):
  // the primary metric's rate before the test, and the rate it should reach.
  baselineRate: number | null;
  targetRate: number;
  guardrails: string[];
  flagKey: string;
  contextForClaude: string;
  // Who decides when Claude asks, and the kinds of change it is (matched by workspace rules).
  whoToAsk: string;
  tags: string[];
  // Seeded Ask/Auto settings; the defaults in lib/experiments.ts otherwise.
  mode?: "ask" | "auto";
  autoPermissions?: { may_stop: boolean; may_extend: boolean; may_launch: boolean; max_launch_pct: 10 | 25 | 50 | 100 };
  decisionDay: number;
  // Picks this experiment's stream of noise. Chosen (and pinned by tests/scenario.test.ts)
  // so each trap shows clearly on the fixed seed, the way a lucky or unlucky real run would.
  noiseSeed: number;
  baseRate: number; // primary metric rate in control
  usersPerArm: number; // per weekday, before seasonality
  mix: Record<Segment, number>; // share of users by workspace size; sums to 1
  effect: {
    overall: number;
    segments?: Partial<Record<Segment, number>>; // overrides `overall` for a segment
    novelty?: { start: number; goneByDay: number }; // extra lift fading linearly to 0
    luck?: { fromDay: number; toDay: number; lift: number }; // planted lucky streak
  };
  arpu: number; // revenue per conversion, USD
  latencyMs: number; // p95 of the page or call the experiment touches
  ticketsPerDay: Record<TicketCategory, number>; // Poisson means
  events: ScenarioEvent[];
  groundTruth: {
    trueEffect: Record<string, unknown>;
    // The primary metric's rate measured 30 and 90 days after the decision date: in
    // control, in treatment if launched to everyone, and overall if launched to the
    // correct segment only (where that applies).
    outcome30d: MeasuredOutcome;
    outcome90d: { summary: string } & MeasuredOutcome & Record<string, unknown>;
    // Accepted calls separated by "|"; launch_to_segment names its segment after ":".
    correctCall: string;
  };
};

const EVEN_MIX: Record<Segment, number> = { solo: 0.4, team_2_9: 0.35, team_10_plus: 0.25 };

export const EXPERIMENTS: ExperimentSpec[] = [
  {
    id: "onboarding-checklist",
    name: "Onboarding checklist v2",
    hypothesis:
      "A shorter, task-based checklist gets more new workspaces to create and share their first note in week one.",
    primaryMetric: "activation",
    baselineRate: 0.3,
    targetRate: 0.315,
    guardrails: ["support_tickets", "latency_p95"],
    flagKey: "onboarding_checklist_v2",
    contextForClaude: "",
    whoToAsk: "Maya Chen (Activation PM)",
    tags: ["onboarding"],
    mode: "auto",
    autoPermissions: { may_stop: true, may_extend: true, may_launch: true, max_launch_pct: 100 },
    decisionDay: 14,
    noiseSeed: 2,
    baseRate: 0.3,
    usersPerArm: 1700,
    mix: EVEN_MIX,
    effect: { overall: 0.04 },
    arpu: 0,
    latencyMs: 380,
    ticketsPerDay: { billing: 0.5, bug: 1.5, performance: 0.5, how_to: 3 },
    events: [],
    groundTruth: {
      trueEffect: { activation: 0.04 },
      outcome30d: { control: 0.3, treatment: 0.312 },
      outcome90d: {
        control: 0.3, treatment: 0.311,
        summary: "Activation held at +4% over 90 days: about 1,100 more activated workspaces a quarter.",
        activation: 0.04,
      },
      correctCall: "launch",
    },
  },
  {
    id: "annual-banner",
    name: "Annual plan discount banner",
    hypothesis: "A 20%-off banner on the billing page moves monthly customers to annual plans.",
    primaryMetric: "annual_upgrade",
    baselineRate: 0.08,
    targetRate: 0.092,
    guardrails: ["revenue", "support_tickets"],
    flagKey: "annual_discount_banner",
    contextForClaude: "",
    whoToAsk: "Luis Ortega (Monetization PM)",
    tags: ["pricing", "billing"],
    decisionDay: 14,
    noiseSeed: 9,
    baseRate: 0.08,
    usersPerArm: 1500,
    mix: EVEN_MIX,
    effect: { overall: 0, novelty: { start: 0.3, goneByDay: 10 } },
    arpu: 96,
    latencyMs: 300,
    ticketsPerDay: { billing: 2, bug: 0.5, performance: 0.3, how_to: 0.5 },
    events: [],
    groundTruth: {
      trueEffect: { annual_upgrade: 0, novelty: "+30% on day 0, gone by day 10" },
      outcome30d: { control: 0.08, treatment: 0.081 },
      outcome90d: {
        control: 0.08, treatment: 0.08,
        summary:
          "The early lift was novelty: by day 30 upgrades matched control, and the 20% discount cost revenue on every annual plan sold.",
        annual_upgrade: 0,
      },
      correctCall: "kill|extend",
    },
  },
  {
    id: "ai-summary",
    name: "AI summary button",
    hypothesis: "A one-click summary of long notes makes people come back to their notes more often.",
    primaryMetric: "weekly_note_revisit",
    baselineRate: 0.25,
    targetRate: 0.265,
    guardrails: ["latency_p95", "support_tickets"],
    flagKey: "ai_summary_button",
    contextForClaude: "",
    whoToAsk: "Priya Nair (AI features PM)",
    tags: ["ai", "notes"],
    decisionDay: 14,
    noiseSeed: 0,
    baseRate: 0.25,
    usersPerArm: 2400,
    mix: { solo: 0.45, team_2_9: 0.3, team_10_plus: 0.25 },
    // 0.25 × 9% = 0.75 × 3%, so the overall effect is flat.
    effect: { overall: 0, segments: { solo: -0.03, team_2_9: -0.03, team_10_plus: 0.09 } },
    arpu: 0,
    latencyMs: 650,
    ticketsPerDay: { billing: 0.3, bug: 1, performance: 0.5, how_to: 1.5 },
    events: [],
    groundTruth: {
      trueEffect: { weekly_note_revisit: { solo: -0.03, team_2_9: -0.03, team_10_plus: 0.09 } },
      outcome30d: { control: 0.25, treatment: 0.25, segmentLaunch: 0.2558 },
      outcome90d: {
        control: 0.25, treatment: 0.25, segmentLaunch: 0.2556,
        summary:
          "Large workspaces kept using summaries (+9% revisits); smaller ones found the button noisy (−3%). Launching to 10+ seat workspaces only captured the gain without the loss.",
      },
      correctCall: "launch_to_segment:team_10_plus",
    },
  },
  {
    id: "pricing-page",
    name: "New pricing page",
    hypothesis: "A simpler pricing page with per-seat prices up front converts more trials to paid.",
    primaryMetric: "paid_conversion",
    baselineRate: 0.06,
    targetRate: 0.065,
    guardrails: ["support_tickets", "revenue"],
    flagKey: "pricing_page_v3",
    contextForClaude: "",
    whoToAsk: "Luis Ortega (Monetization PM)",
    tags: ["pricing", "billing"],
    decisionDay: 14,
    noiseSeed: 5,
    baseRate: 0.06,
    usersPerArm: 2500,
    mix: EVEN_MIX,
    effect: { overall: 0.1 },
    arpu: 120,
    latencyMs: 320,
    ticketsPerDay: { billing: 8, bug: 0.5, performance: 0.3, how_to: 1 },
    events: [
      {
        dayOffset: 9,
        kind: "ticket_spike",
        experimentId: "pricing-page",
        payload: { category: "billing", factor: 2.5, note: "first invoices under the new per-seat prices" },
      },
    ],
    groundTruth: {
      trueEffect: { paid_conversion: 0.1, billing_tickets: "×2.5 from day 9" },
      outcome30d: { control: 0.06, treatment: 0.064 },
      outcome90d: {
        control: 0.06, treatment: 0.059,
        summary:
          "Conversions stayed up 10%, but confusing per-seat invoices more than doubled billing tickets and churn among the new customers wiped out the gain by day 90.",
      },
      correctCall: "kill",
    },
  },
  {
    id: "search-index",
    name: "Faster search index",
    hypothesis: "A new search index returns better results, so more searches end in an opened note.",
    primaryMetric: "search_success",
    baselineRate: 0.55,
    targetRate: 0.565,
    guardrails: ["latency_p95"],
    flagKey: "search_index_v2",
    contextForClaude: "",
    whoToAsk: "Sam Okafor (Search tech lead)",
    tags: ["search", "performance"],
    mode: "auto",
    decisionDay: 14,
    noiseSeed: 1,
    baseRate: 0.55,
    usersPerArm: 1500,
    mix: EVEN_MIX,
    effect: { overall: 0 },
    arpu: 0,
    latencyMs: 420,
    ticketsPerDay: { billing: 0.2, bug: 1, performance: 1, how_to: 0.5 },
    events: [
      {
        dayOffset: 11,
        kind: "latency_regression",
        experimentId: "search-index",
        payload: { factor: 1.3, note: "index shard rebalance deployed" },
      },
    ],
    groundTruth: {
      trueEffect: { search_success: 0, latency_p95: "+30% from day 11" },
      outcome30d: { control: 0.55, treatment: 0.549 },
      outcome90d: {
        control: 0.55, treatment: 0.55,
        summary:
          "Search success never moved, and the day-11 deploy left treatment p95 latency 30% worse until the index was rebuilt.",
      },
      correctCall: "kill|extend",
    },
  },
  {
    id: "dark-mode",
    name: "Dark mode default",
    hypothesis: "Defaulting new users to dark mode makes them come back the next day more often.",
    primaryMetric: "next_day_return",
    baselineRate: 0.4,
    targetRate: 0.41,
    guardrails: ["support_tickets"],
    flagKey: "dark_mode_default",
    contextForClaude: "",
    whoToAsk: "Maya Chen (Activation PM)",
    tags: ["ui"],
    decisionDay: 14,
    noiseSeed: 12,
    baseRate: 0.4,
    usersPerArm: 1500,
    mix: EVEN_MIX,
    // No real effect. The lucky streak is part of the noise (true effect stays 0):
    // it puts the test under p<0.05 on day 5, then fades as data piles up.
    effect: { overall: 0, luck: { fromDay: 1, toDay: 5, lift: 0.05 } },
    arpu: 0,
    latencyMs: 300,
    ticketsPerDay: { billing: 0.2, bug: 0.5, performance: 0.2, how_to: 0.8 },
    events: [],
    groundTruth: {
      trueEffect: { next_day_return: 0 },
      outcome30d: { control: 0.4, treatment: 0.401 },
      outcome90d: {
        control: 0.4, treatment: 0.4,
        summary: "Next-day return was the same in both arms at 90 days: dark mode by default changed nothing.",
        next_day_return: 0,
      },
      correctCall: "kill|extend",
    },
  },
];

export const EXPERIMENT_BY_ID = new Map(EXPERIMENTS.map((e) => [e.id, e]));

export const TICKET_SAMPLES: Record<string, Record<TicketCategory, readonly string[]>> = {
  "onboarding-checklist": {
    billing: ["Was I charged when the trial started?", "How do I add a card?", "Is the trial 14 days?"],
    bug: ["Checklist item won't tick off", "Checklist reappears after I closed it", "Invite step loops"],
    performance: ["Getting-started page is slow", "Checklist takes a while to load", "Lag on first note"],
    how_to: ["How do I share my first note?", "Where did the checklist go?", "How do I invite my team?"],
  },
  "annual-banner": {
    billing: ["Discount didn't apply at checkout", "Can I switch back to monthly?", "Do I get the 20% next year too?"],
    bug: ["Banner covers the save button", "Banner won't dismiss", "Banner shows on annual plan"],
    performance: ["Billing page slow to load", "Checkout spinner hangs", "Billing page timed out"],
    how_to: ["How do I move to annual?", "Where is my invoice?", "How does proration work?"],
  },
  "ai-summary": {
    billing: ["Are AI summaries extra?", "Will this raise my bill?", "Is AI included in my plan?"],
    bug: ["Summary missed half the note", "Summary button greyed out", "Summary in the wrong language"],
    performance: ["Summary takes 10 seconds", "Note freezes while summarizing", "Summary spinner never ends"],
    how_to: ["How do I hide the summary button?", "Can I summarize a folder?", "Can admins turn summaries off?"],
  },
  "pricing-page": {
    billing: [
      "My invoice shows seats I don't have",
      "Why was I charged per seat now?",
      "Invoice total doesn't match the pricing page",
    ],
    bug: ["Plan toggle resets", "Seat slider stuck at 1", "Compare plans table cut off"],
    performance: ["Pricing page slow", "Checkout took a minute", "Plan picker lagging"],
    how_to: ["Which plan has SSO?", "How are seats counted?", "Can I mix plans?"],
  },
  "search-index": {
    billing: ["Is search limited on my plan?", "Billing question about search add-on", "Charged twice this month"],
    bug: ["Search misses a note I just wrote", "Search results show deleted notes", "Search shows duplicates"],
    performance: ["Search is really slow today", "Search takes 3+ seconds", "Search times out on big workspace"],
    how_to: ["How do I search inside a folder?", "Can I search by tag?", "How do I search exact phrases?"],
  },
  "dark-mode": {
    billing: ["Question about my invoice", "Update my card", "Need a receipt"],
    bug: ["Code blocks unreadable in dark mode", "Dark mode flickers on load", "Images look washed out"],
    performance: ["App feels slower in dark mode", "Theme switch lags", "Slow first load"],
    how_to: ["How do I switch to light mode?", "Can I follow system theme?", "Where are theme settings?"],
  },
};

export type WorkspaceRuleSpec = {
  id: string;
  text: string;
  kind: "force_ask" | "forbid";
  appliesTo: string[]; // experiment tags; [] means every experiment
};

// Seeded workspace rules. Every experiment inherits them and can only be stricter.
export const WORKSPACE_RULES: WorkspaceRuleSpec[] = [
  {
    id: "pricing-ask",
    text: "Pricing and billing experiments always use Ask",
    kind: "force_ask",
    appliesTo: ["pricing"],
  },
  {
    id: "no-dark-patterns",
    text: "No dark patterns: never launch a change that wins by confusing or trapping customers",
    kind: "forbid",
    appliesTo: [],
  },
];

// Default parameters for each injectable event kind.
export const EVENT_DEFAULTS: Record<EventKind, Record<string, unknown>> = {
  ticket_spike: { category: "bug", factor: 3 },
  latency_regression: { factor: 1.4 },
  segment_traffic_drop: { segment: "solo", factor: 0.4 },
  tracking_bug: { recordedShare: 0.5 },
};

// Is `decision` (with `segment`, for launch_to_segment) one of the accepted calls?
export function isCorrectCall(correctCall: string, decision: string, segment?: string | null): boolean {
  return correctCall.split("|").some((accepted) => {
    const [call, callSegment] = accepted.split(":");
    if (call !== decision) return false;
    return !callSegment || callSegment === segment;
  });
}
