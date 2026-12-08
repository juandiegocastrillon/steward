// Pure generators: scenario + events + day in, rows out. No database, so tests,
// Reset, Inject (which regenerates today) and Skip 90 days all share them.

import { dayToDate, weekday } from "./clock";
import { applyEvents } from "./events";
import { rng } from "./prng";
import {
  ARMS,
  EXPERIMENT_BY_ID,
  SEED_VERSION,
  SEGMENTS,
  TICKET_CATEGORIES,
  TICKET_SAMPLES,
  type Arm,
  type ExperimentSpec,
  type ScenarioEvent,
  type Segment,
} from "./scenario";

export type MetricRow = {
  experimentId: string;
  date: string;
  arm: Arm;
  segment: Segment | "all";
  users: number;
  conversions: number;
  revenue: string;
  latencyP95: number;
};

export type TicketRow = {
  date: string;
  experimentId: string;
  category: string;
  count: number;
  sampleText: string;
};

// Users by weekday (Mon..Sun) and a milder swing in the conversion rate.
const USER_SEASONALITY = [1, 1.05, 1.05, 1, 0.9, 0.55, 0.5];
const RATE_SEASONALITY = [1, 1.01, 1.01, 1, 0.98, 0.96, 0.96];

// The planted relative lift for one segment on one day, before events.
export function trueLift(exp: ExperimentSpec, segment: Segment, day: number): number {
  const { overall, segments, novelty, luck } = exp.effect;
  let lift = segments?.[segment] ?? overall;
  if (novelty && day < novelty.goneByDay) lift += novelty.start * (1 - day / novelty.goneByDay);
  if (luck && day >= luck.fromDay && day <= luck.toDay) lift += luck.lift;
  return lift;
}

export function generateDay(
  day: number,
  experimentIds: readonly string[],
  events: readonly ScenarioEvent[],
  seedVersion = SEED_VERSION,
): { metrics: MetricRow[]; tickets: TicketRow[] } {
  const date = dayToDate(day);
  const dow = weekday(day);
  const metrics: MetricRow[] = [];
  const tickets: TicketRow[] = [];

  for (const id of experimentIds) {
    const exp = EXPERIMENT_BY_ID.get(id);
    if (!exp) continue;
    const shocks = applyEvents(events, id, day);

    for (const arm of ARMS) {
      const total = { users: 0, conversions: 0, revenue: 0, latencyWeighted: 0 };
      for (const segment of SEGMENTS) {
        const r = rng(`${seedVersion}:${id}:${exp.noiseSeed}:${day}:${segment}:${arm}`);
        let users = Math.round(
          exp.usersPerArm * exp.mix[segment] * USER_SEASONALITY[dow] * (1 + 0.04 * r.gauss()),
        );
        if (arm === "treatment") users = Math.round(users * shocks.trafficFactor(segment));
        users = Math.max(0, users);

        const lift = arm === "treatment" ? trueLift(exp, segment, day) : 0;
        const rate = Math.min(0.99, exp.baseRate * RATE_SEASONALITY[dow] * (1 + lift));
        const recorded = arm === "treatment" ? shocks.recordedShare : 1;
        let conversions = 0;
        for (let i = 0; i < users; i++) {
          if (r.next() < rate && r.next() < recorded) conversions++;
        }

        const latency =
          exp.latencyMs * (1 + 0.03 * r.gauss()) * (arm === "treatment" ? shocks.latencyFactor : 1);
        const revenue = conversions * exp.arpu;

        metrics.push(row(exp.id, date, arm, segment, users, conversions, revenue, latency));
        total.users += users;
        total.conversions += conversions;
        total.revenue += revenue;
        total.latencyWeighted += latency * users;
      }
      metrics.push(
        row(
          exp.id,
          date,
          arm,
          "all",
          total.users,
          total.conversions,
          total.revenue,
          total.users ? total.latencyWeighted / total.users : exp.latencyMs,
        ),
      );
    }

    const tr = rng(`${seedVersion}:${id}:${exp.noiseSeed}:${day}:tickets`);
    for (const category of TICKET_CATEGORIES) {
      const mean = exp.ticketsPerDay[category] * USER_SEASONALITY[dow] * shocks.ticketFactor(category);
      const count = tr.poisson(mean);
      if (count === 0) continue;
      tickets.push({
        date,
        experimentId: id,
        category,
        count,
        sampleText: tr.pick(TICKET_SAMPLES[id][category]),
      });
    }
  }
  return { metrics, tickets };
}

function row(
  experimentId: string,
  date: string,
  arm: Arm,
  segment: Segment | "all",
  users: number,
  conversions: number,
  revenue: number,
  latency: number,
): MetricRow {
  return {
    experimentId,
    date,
    arm,
    segment,
    users,
    conversions,
    revenue: revenue.toFixed(2),
    latencyP95: Math.round(latency * 10) / 10,
  };
}
