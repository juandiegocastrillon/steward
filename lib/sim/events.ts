// What the events in force on a day do to one experiment's draws. An event with
// `dayOffset` ≤ the day stays in force (a shock, not a blip) until Reset. Scripted
// traps (the pricing page's billing spike, the search deploy) and Inject use the
// same four kinds.

import type { ScenarioEvent, Segment, TicketCategory } from "./scenario";

export type Shocks = {
  latencyFactor: number; // treatment p95 multiplier
  recordedShare: number; // share of treatment conversions that get recorded
  trafficFactor(segment: Segment): number; // treatment users multiplier
  ticketFactor(category: TicketCategory): number;
};

const num = (v: unknown, fallback: number) => (typeof v === "number" ? v : fallback);

export function applyEvents(events: readonly ScenarioEvent[], experimentId: string, day: number): Shocks {
  let latencyFactor = 1;
  let recordedShare = 1;
  const traffic = new Map<string, number>();
  const tickets = new Map<string, number>();

  for (const e of events) {
    if (e.experimentId !== experimentId || e.dayOffset > day) continue;
    const p = e.payload;
    switch (e.kind) {
      case "latency_regression":
        latencyFactor *= num(p.factor, 1.4);
        break;
      case "tracking_bug":
        recordedShare *= num(p.recordedShare, 0.5);
        break;
      case "segment_traffic_drop": {
        const segment = String(p.segment ?? "solo");
        traffic.set(segment, (traffic.get(segment) ?? 1) * num(p.factor, 0.4));
        break;
      }
      case "ticket_spike": {
        const category = String(p.category ?? "bug");
        tickets.set(category, (tickets.get(category) ?? 1) * num(p.factor, 3));
        break;
      }
    }
  }

  return {
    latencyFactor,
    recordedShare,
    trafficFactor: (segment) => traffic.get(segment) ?? 1,
    ticketFactor: (category) => tickets.get(category) ?? 1,
  };
}
