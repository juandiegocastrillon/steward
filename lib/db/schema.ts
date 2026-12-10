// The whole database, from docs/specs/prototype-technical-spec.md (Data model).
//
// Column names are camelCase here and snake_case in Postgres (`casing: "snake_case"`
// in the client and drizzle.config.ts).
//
// Every table that holds part of a visitor's simulated world has `worldId`, an index
// on it, and a foreign key to `worlds` with `on delete cascade`, so Reset is
// "delete the world, then seed it again", and deleting an idle visitor deletes it all.
//
// Enum-like columns (mode, status, decision, severity, ...) are plain text, checked
// with Zod in code: easier to change than Postgres enums.

import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

// One per `steward_visitor` cookie: `id` is the UUID in the cookie, and the world id.
export const visitors = pgTable("visitors", {
  id: uuid().primaryKey().defaultRandom(),
  createdAt: createdAt(),
  lastSeen: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

// One per visitor (world id = visitor id): the simulated clock.
export const worlds = pgTable("worlds", {
  id: uuid()
    .primaryKey()
    .references(() => visitors.id, { onDelete: "cascade" }),
  simDate: date().notNull(),
  seedVersion: integer().notNull(),
  createdAt: createdAt(),
  // Touched by every simulator action; the cleanup cron deletes worlds idle for 14 days.
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

const worldId = () =>
  uuid()
    .notNull()
    .references(() => worlds.id, { onDelete: "cascade" });

// The 6 experiments and their settings form. `id` is a readable slug, unique per world.
export const experiments = pgTable(
  "experiments",
  {
    worldId: worldId(),
    id: text().notNull(),
    name: text().notNull(),
    hypothesis: text().notNull(),
    primaryMetric: text().notNull(),
    // The hypothesis's goal as hard numbers on the primary metric's rate: where it
    // stood before the test (null when there was no baseline yet) and where it should get.
    baselineRate: real(),
    targetRate: real(),
    guardrails: jsonb().notNull().default([]),
    flagKey: text().notNull(),
    mode: text().notNull().default("ask"), // ask | auto
    autoPermissions: jsonb().notNull().default({}),
    autoConfidenceThreshold: real().notNull().default(0.8),
    contextForClaude: text().notNull().default(""),
    // Who decides when Claude asks, e.g. "Priya (Growth PM)".
    whoToAsk: text().notNull().default(""),
    // Kinds of change, e.g. ["pricing"], matched against workspace rules.
    tags: jsonb().notNull().default([]),
    status: text().notNull(), // running | ready_for_review | launched | killed | ...
    startDate: date().notNull(),
    decisionDate: date().notNull(),
  },
  (t) => [primaryKey({ columns: [t.worldId, t.id] }), index().on(t.worldId)],
);

// Simulated feature flags.
export const flags = pgTable(
  "flags",
  {
    worldId: worldId(),
    key: text().notNull(),
    rolloutPct: integer().notNull().default(0),
    variants: jsonb().notNull().default([]),
    updatedBy: text().notNull().default("seed"),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.worldId, t.key] }), index().on(t.worldId)],
);

// One row per experiment, arm, segment and day.
export const dailyMetrics = pgTable(
  "daily_metrics",
  {
    worldId: worldId(),
    experimentId: text().notNull(),
    date: date().notNull(),
    arm: text().notNull(), // control | treatment
    segment: text().notNull(), // "all", or e.g. "team_10_plus", "solo", "ios"
    users: integer().notNull(),
    conversions: integer().notNull(),
    revenue: numeric({ precision: 12, scale: 2 }).notNull().default("0"),
    latencyP95: real(),
  },
  (t) => [
    primaryKey({ columns: [t.worldId, t.experimentId, t.date, t.arm, t.segment] }),
    index().on(t.worldId),
  ],
);

// Support tickets tagged to experiments.
export const tickets = pgTable(
  "tickets",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    worldId: worldId(),
    date: date().notNull(),
    experimentId: text(),
    category: text().notNull(),
    count: integer().notNull(),
    sampleText: text().notNull().default(""),
  },
  (t) => [index().on(t.worldId)],
);

// Hidden true effects and 90-day outcomes. Never exposed to agent tools.
export const groundTruth = pgTable(
  "ground_truth",
  {
    worldId: worldId(),
    experimentId: text().notNull(),
    trueEffect: jsonb().notNull(),
    // { control, treatment, segmentLaunch? }: measured primary rates (lib/sim/scenario.ts).
    outcome30d: jsonb().notNull().default({}),
    outcome90d: jsonb().notNull(),
    correctCall: text().notNull(), // launch | launch_to_segment | kill | extend
  },
  (t) => [primaryKey({ columns: [t.worldId, t.experimentId] }), index().on(t.worldId)],
);

// Scripted and injected events, with the day they apply.
export const scenarioEvents = pgTable(
  "scenario_events",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    worldId: worldId(),
    dayOffset: integer().notNull(),
    kind: text().notNull(),
    experimentId: text(),
    payload: jsonb().notNull().default({}),
    applied: boolean().notNull().default(false),
  },
  (t) => [index().on(t.worldId)],
);

// Every scripted agent run and the steps the side panel replays.
export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid().primaryKey().defaultRandom(),
    worldId: worldId(),
    agent: text().notNull(), // monitor | decision
    experimentId: text(),
    simDay: integer().notNull(),
    steps: jsonb().notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.worldId)],
);

// The Audit: each call Claude made.
export const recommendations = pgTable(
  "recommendations",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    worldId: worldId(),
    runId: uuid()
      .notNull()
      .references(() => agentRuns.id),
    experimentId: text().notNull(),
    simDay: integer().notNull(),
    decision: text().notNull(), // launch | launch_to_segment | extend | tweak | kill | ask
    segment: text(),
    tweak: text(),
    // The primary metric's rate predicted at 90 days if the call is followed, with a 95% interval.
    predictedRate90d: real("predicted_rate_90d").notNull(),
    predictedLow: real().notNull(),
    predictedHigh: real().notNull(),
    confidence: real().notNull(),
    // { rules, traps, outside }: each a list of { name, status: pass | warn | fail, detail }.
    checks: jsonb().notNull().default({}),
    rationale: text().notNull(),
    evidence: jsonb().notNull().default([]),
    risks: jsonb().notNull().default([]),
    whatWouldChangeMyMind: text().notNull().default(""),
    userResponse: text().notNull().default("pending"), // agree | override | pending
    overrideReason: text(),
    respondedAt: timestamp({ withTimezone: true }),
    acted: boolean().notNull().default(false),
    // Set by Skip 90 days: the primary rate measured if the call was followed, whether
    // the 90-day one fell inside the predicted interval, and the call's score (only the
    // decision-date call is scored; earlier ones are not_scored).
    measuredRate30d: real("measured_rate_30d"),
    measuredRate90d: real("measured_rate_90d"),
    withinInterval: boolean(),
    score: text(), // correct | wrong | not_scored
    createdAt: createdAt(),
  },
  (t) => [index().on(t.worldId)],
);

// Monitor flags.
export const alerts = pgTable(
  "alerts",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    worldId: worldId(),
    runId: uuid()
      .notNull()
      .references(() => agentRuns.id),
    experimentId: text().notNull(),
    severity: text().notNull(), // info | warning | critical
    metric: text().notNull(),
    summary: text().notNull(),
    // { key, lines }: `key` names the script entry or injected event, so it alerts once.
    evidence: jsonb().notNull().default({}),
    acknowledged: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.worldId)],
);

// Seeded rules every experiment inherits. An experiment can be stricter, never looser:
// a `force_ask` rule keeps any experiment with a matching tag in Ask mode.
export const workspaceRules = pgTable(
  "workspace_rules",
  {
    worldId: worldId(),
    id: text().notNull(),
    text: text().notNull(),
    kind: text().notNull(), // force_ask | forbid
    appliesTo: jsonb().notNull().default([]), // experiment tags; [] means every experiment
  },
  (t) => [primaryKey({ columns: [t.worldId, t.id] }), index().on(t.worldId)],
);

// Simulator requests, for the 60-per-visitor-per-hour limit on /api/sim/*.
export const requestLog = pgTable(
  "request_log",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    visitorId: uuid()
      .notNull()
      .references(() => visitors.id, { onDelete: "cascade" }),
    kind: text().notNull(), // sim
    createdAt: createdAt(),
  },
  (t) => [index().on(t.visitorId, t.createdAt)],
);
