// Every row of a fresh world, as plain data (no database), so Reset can be checked
// for determinism in a unit test.

import {
  DEFAULT_AUTO_PERMISSIONS,
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_MODE,
  type AutoPermissions,
} from "../experiments";
import { dayToDate } from "./clock";
import { generateDay, type MetricRow, type TicketRow } from "./generate";
import { EXPERIMENTS, SEED_VERSION, START_DAY, WORKSPACE_RULES, type ScenarioEvent } from "./scenario";

export type BuiltWorld = {
  world: { id: string; simDate: string; seedVersion: number };
  experiments: {
    worldId: string;
    id: string;
    name: string;
    hypothesis: string;
    primaryMetric: string;
    baselineRate: number | null;
    targetRate: number;
    guardrails: string[];
    flagKey: string;
    mode: string;
    autoPermissions: AutoPermissions;
    autoConfidenceThreshold: number;
    contextForClaude: string;
    whoToAsk: string;
    tags: string[];
    status: string;
    startDate: string;
    decisionDate: string;
  }[];
  flags: { worldId: string; key: string; rolloutPct: number; variants: unknown[] }[];
  workspaceRules: { worldId: string; id: string; text: string; kind: string; appliesTo: string[] }[];
  groundTruth: {
    worldId: string;
    experimentId: string;
    trueEffect: unknown;
    outcome30d: unknown;
    outcome90d: unknown;
    correctCall: string;
  }[];
  scenarioEvents: (ScenarioEvent & { worldId: string; applied: boolean })[];
  dailyMetrics: (MetricRow & { worldId: string })[];
  tickets: (TicketRow & { worldId: string })[];
};

export function buildWorld(worldId: string, seedVersion = SEED_VERSION): BuiltWorld {
  const events = EXPERIMENTS.flatMap((e) => e.events);
  const ids = EXPERIMENTS.map((e) => e.id);
  const dailyMetrics: BuiltWorld["dailyMetrics"] = [];
  const tickets: BuiltWorld["tickets"] = [];
  for (let day = 0; day <= START_DAY; day++) {
    const rows = generateDay(day, ids, events, seedVersion);
    dailyMetrics.push(...rows.metrics.map((r) => ({ ...r, worldId })));
    tickets.push(...rows.tickets.map((r) => ({ ...r, worldId })));
  }

  return {
    world: { id: worldId, simDate: dayToDate(START_DAY), seedVersion },
    experiments: EXPERIMENTS.map((e) => ({
      worldId,
      id: e.id,
      name: e.name,
      hypothesis: e.hypothesis,
      primaryMetric: e.primaryMetric,
      baselineRate: e.baselineRate,
      targetRate: e.targetRate,
      guardrails: e.guardrails,
      flagKey: e.flagKey,
      mode: e.mode ?? DEFAULT_MODE,
      autoPermissions: e.autoPermissions ?? DEFAULT_AUTO_PERMISSIONS,
      autoConfidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
      contextForClaude: e.contextForClaude,
      whoToAsk: e.whoToAsk,
      tags: e.tags,
      status: e.decisionDay <= START_DAY ? "ready_for_review" : "running",
      startDate: dayToDate(0),
      decisionDate: dayToDate(e.decisionDay),
    })),
    flags: EXPERIMENTS.map((e) => ({
      worldId,
      key: e.flagKey,
      rolloutPct: 50,
      variants: [
        { key: "control", weight: 50 },
        { key: "treatment", weight: 50 },
      ],
    })),
    workspaceRules: WORKSPACE_RULES.map((r) => ({ worldId, ...r })),
    groundTruth: EXPERIMENTS.map((e) => ({
      worldId,
      experimentId: e.id,
      trueEffect: e.groundTruth.trueEffect,
      outcome30d: e.groundTruth.outcome30d,
      outcome90d: e.groundTruth.outcome90d,
      correctCall: e.groundTruth.correctCall,
    })),
    scenarioEvents: events.map((e) => ({ ...e, worldId, applied: e.dayOffset <= START_DAY })),
    dailyMetrics,
    tickets,
  };
}
