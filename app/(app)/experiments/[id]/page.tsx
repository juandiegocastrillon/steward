import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AgentPanel } from "@/components/agent-panel";
import { AlertList } from "@/components/alert-list";
import { CumulativeRateChart, LatencyChart, RateChart, TicketsChart } from "@/components/charts";
import { RecommendationCard } from "@/components/recommendation-card";
import { Badge, Card, FlagLink, ModeBadge, SectionTitle, Slot, StatusBadge, buttonSecondary } from "@/components/ui";
import {
  agentRunsFor,
  getExperiment,
  latestRecommendation,
  metricsByDay,
  openAlerts,
  segmentSummary,
  ticketsByDay,
} from "@/lib/db/queries";
import {
  integer,
  metricDefinition,
  metricLabel,
  points,
  pValue,
  rate,
  segmentLabel,
  SIGNIFICANCE,
  TICKET_LABELS,
} from "@/lib/labels";
import { currentWorld } from "@/lib/session";
import { cumulativeRates, rateInterval, summarize } from "@/lib/sim/series";
import { TICKET_CATEGORIES } from "@/lib/sim/scenario";

function Tile({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="rounded-[10px] bg-panel px-3.5 py-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
      {note && <div className="text-xs text-muted">{note}</div>}
    </div>
  );
}

const pctPoints = (x: number) => Math.round(x * 10000) / 100; // 0.0312 → 3.12

async function Decision({ id }: { id: string }) {
  const { world, worldId } = await currentWorld();
  const exp = await getExperiment(worldId, id);
  if (!exp) notFound();

  const [days, segments, tickets, rec, alerts, runs] = await Promise.all([
    metricsByDay(worldId, id),
    segmentSummary(worldId, id),
    ticketsByDay(worldId, id),
    latestRecommendation(worldId, id),
    openAlerts(worldId, id),
    agentRunsFor(worldId, id),
  ]);
  const summary = summarize(days);
  const cumulative = cumulativeRates(days);
  const metric = metricLabel(exp.primaryMetric);
  const significant = summary.pValue < SIGNIFICANCE;
  const day = Math.min(world.day, exp.decisionDay) - exp.startDay;
  const total = exp.decisionDay - exp.startDay;

  const rateData = days.map((d) => ({
    day: d.day,
    control: d.control.users ? pctPoints(d.control.conversions / d.control.users) : 0,
    treatment: d.treatment.users ? pctPoints(d.treatment.conversions / d.treatment.users) : 0,
  }));
  const runningData = cumulative.map((c) => ({
    day: c.day,
    control: pctPoints(c.control),
    treatment: pctPoints(c.treatment),
    band: [pctPoints(c.treatmentLow), pctPoints(c.treatmentHigh)] as [number, number],
    p: c.pValue,
  }));
  const latencyData = days.map((d) => ({
    day: d.day,
    control: d.control.latencyP95 ?? 0,
    treatment: d.treatment.latencyP95 ?? 0,
  }));
  const ticketData = days.map((d) => {
    const t = tickets.days.find((x) => x.day === d.day);
    const row: { day: number } & Record<string, number> = { day: d.day };
    for (const c of TICKET_CATEGORIES) row[c] = t?.[c] ?? 0;
    return row;
  });
  const isGuardrail = (g: string) => exp.guardrails.includes(g);
  // Where the treatment arm's rate stands against the hypothesis's target rate,
  // with a 95% interval on that rate.
  const t = summary.treatment;
  const ti = rateInterval(t.users, t.conversions);
  const target = exp.targetRate;
  const targetNote =
    target === null
      ? "No target set"
      : ti.low >= target
        ? `Treatment at ${rate(t.rate)}: reached`
        : ti.high < target
          ? `Treatment at ${rate(t.rate)}: short of it`
          : `Treatment at ${rate(t.rate)}: too close to call`;
  // Treatment minus control in percentage points, with its 95% CI (the test's CI
  // on the relative lift, scaled back by the control rate).
  const diff = t.rate - summary.control.rate;
  const diffLow = summary.ciLow * summary.control.rate;
  const diffHigh = summary.ciHigh * summary.control.rate;
  const goal =
    target === null
      ? "Not set"
      : exp.baselineRate === null
        ? `Reach ${rate(target)} (no baseline yet)`
        : `${rate(exp.baselineRate)} → ${rate(target)}`;

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted">
        <div>
          <Link href="/" className="text-muted">
            Experiments
          </Link>{" "}
          / {exp.name}
        </div>
        <Link href={`/experiments/${id}/settings`} className="text-muted">
          Settings
        </Link>
      </div>

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          {exp.status === "ready_for_review" ? (
            <Badge tone="clay">
              Decision point · day {total} of {total}
            </Badge>
          ) : (
            <StatusBadge status={exp.status} />
          )}
          {exp.status === "running" && (
            <Badge>
              Day {day} of {total}
            </Badge>
          )}
          <ModeBadge mode={exp.mode} />
        </div>
        <h1 className="m-0 font-serif text-[32px] font-medium">{exp.name}</h1>
        <FlagLink experimentId={id} flagKey={exp.flagKey} />
        <div className="text-muted">Hypothesis: {exp.hypothesis}</div>
        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-1">
          <div className="flex gap-1.5">
            <dt className="text-muted">Primary metric</dt>
            <dd className="m-0 font-medium">{metric}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted">Target</dt>
            <dd className="m-0 font-medium">{goal}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted">Guardrails</dt>
            <dd className="m-0">{exp.guardrails.length ? exp.guardrails.map(metricLabel).join(", ") : "none set"}</dd>
          </div>
        </dl>
      </header>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5">
          {rec ? (
            <RecommendationCard
              rec={rec}
              primaryMetric={exp.primaryMetric}
              baselineRate={exp.baselineRate}
              targetRate={exp.targetRate}
              whoToAsk={exp.whoToAsk}
              locked={world.revealed}
            />
          ) : (
            <Slot title="Claude's recommendation">
              No recommendation yet. Claude makes the call on the decision date (day {exp.decisionDay}), or
              now if you ask in the agent panel.
            </Slot>
          )}

          <Card aria-labelledby="results" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <SectionTitle id="results">Results so far: {metric}</SectionTitle>
              <span className="text-xs text-muted">
                {metricDefinition(exp.primaryMetric)} · all users, day {days[0]?.day ?? 0} to {days.at(-1)?.day ?? 0}
              </span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
              <Tile
                label="Treatment"
                value={rate(t.rate)}
                note={`95% interval ${rate(ti.low)} to ${rate(ti.high)} · ${integer(t.users)} users`}
              />
              <Tile
                label="Control"
                value={rate(summary.control.rate)}
                note={`${integer(summary.control.users)} users`}
              />
              <Tile
                label={exp.baselineRate === null ? "Target (no baseline yet)" : `Target (baseline ${rate(exp.baselineRate)})`}
                value={target === null ? "—" : rate(target)}
                note={targetNote}
              />
              <Tile
                label="Treatment vs control"
                value={points(diff)}
                note={`95% CI ${points(diffLow)} to ${points(diffHigh)} · ${pValue(summary.pValue)}${significant ? ", significant" : ", not significant"}`}
              />
              <Tile
                label="Traffic split"
                value={`${integer(summary.control.users)} / ${integer(summary.treatment.users)}`}
                note={
                  summary.srm.mismatch ? (
                    <span className="font-medium text-clay-ink">Sample ratio mismatch ({pValue(summary.srm.pValue)})</span>
                  ) : (
                    "Split looks right (sample-ratio check)"
                  )
                }
              />
            </div>
            <CumulativeRateChart
              data={runningData}
              metric={metric}
              target={target === null ? null : pctPoints(target)}
              baseline={exp.baselineRate === null ? null : pctPoints(exp.baselineRate)}
            />
            <details className="rounded-xl border border-line-soft px-4 py-3">
              <summary className="cursor-pointer text-[13px] font-medium">Drill in: each day on its own</summary>
              <div className="mt-3">
                <RateChart
                  data={rateData}
                  metric={metric}
                  target={target === null ? null : pctPoints(target)}
                  baseline={exp.baselineRate === null ? null : pctPoints(exp.baselineRate)}
                />
              </div>
            </details>
          </Card>

          <Card aria-labelledby="segments" className="flex flex-col gap-3">
            <SectionTitle id="segments">By workspace size</SectionTitle>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] border-collapse">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="py-2 font-medium">Segment</th>
                    <th className="py-2 font-medium">Users</th>
                    <th className="py-2 font-medium">Control</th>
                    <th className="py-2 font-medium">Treatment (95% interval)</th>
                    <th className="py-2 text-right font-medium">Difference</th>
                    <th className="py-2 text-right font-medium">p</th>
                  </tr>
                </thead>
                <tbody>
                  {[...segments, { segment: "all", ...summary }].map((s) => {
                    const sig = s.pValue < SIGNIFICANCE;
                    const si = rateInterval(s.treatment.users, s.treatment.conversions);
                    return (
                      <tr key={s.segment} className={`border-t border-line-soft ${s.segment === "all" ? "text-muted" : ""}`}>
                        <td className="py-2">{segmentLabel(s.segment)}</td>
                        <td>{integer(s.control.users + s.treatment.users)}</td>
                        <td>{rate(s.control.rate)}</td>
                        <td>
                          {rate(s.treatment.rate)}{" "}
                          <span className="text-xs text-muted">
                            ({rate(si.low)} to {rate(si.high)})
                          </span>
                        </td>
                        <td className={`text-right ${sig ? "font-semibold" : ""}`}>
                          {points(s.treatment.rate - s.control.rate)}
                        </td>
                        <td className="text-right">{pValue(s.pValue).replace("p = ", "").replace("p ", "")}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card aria-labelledby="guardrails" className="flex flex-col gap-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <SectionTitle id="guardrails">Guardrails</SectionTitle>
              <span className="text-xs text-muted">
                This test&apos;s guardrails:{" "}
                {exp.guardrails.length ? exp.guardrails.map(metricLabel).join(", ") : "none set"}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <div className={isGuardrail("latency_p95") ? "" : "opacity-70"}>
                <LatencyChart data={latencyData} />
              </div>
              <div className={isGuardrail("support_tickets") ? "" : "opacity-70"}>
                <TicketsChart
                  data={ticketData}
                  categories={TICKET_CATEGORIES.map((c) => ({ key: c, label: TICKET_LABELS[c] }))}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <div className="flex flex-col gap-2">
                <div className="text-[13px] font-medium">Ticket samples (most recent)</div>
                <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
                  {TICKET_CATEGORIES.filter((c) => tickets.totals[c]).map((c) => (
                    <li key={c}>
                      <span className="font-medium">
                        {TICKET_LABELS[c]} · {tickets.totals[c]}
                      </span>
                      <span className="text-muted"> · {(tickets.samples[c] ?? []).map((t) => `“${t}”`).join(" ")}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className={`flex flex-col gap-2 ${isGuardrail("revenue") ? "" : "opacity-70"}`}>
                <div className="text-[13px] font-medium">Revenue per user</div>
                <div className="grid grid-cols-2 gap-3">
                  <Tile label="Control" value={`$${summary.revenuePerUser.control.toFixed(2)}`} />
                  <Tile label="Treatment" value={`$${summary.revenuePerUser.treatment.toFixed(2)}`} />
                </div>
              </div>
            </div>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          <section className="flex flex-col gap-1.5 rounded-2xl bg-panel px-5 py-4 text-[13px]">
            <div className="text-base font-semibold">Who decides</div>
            <div>
              {exp.mode === "auto"
                ? "Auto mode: Claude applies its own call within this experiment's limits, and asks otherwise."
                : "Ask mode: Claude recommends, and a person decides."}
            </div>
            <div className="text-muted">Who to ask: {exp.whoToAsk || "not set"}</div>
          </section>
          <section className="flex flex-col gap-2 rounded-2xl bg-panel px-5 py-4">
            <div className="font-semibold">Monitor alerts</div>
            {alerts.length === 0 ? (
              <div className="text-[13px] text-muted">None so far.</div>
            ) : (
              <AlertList alerts={alerts} />
            )}
          </section>
          <AgentPanel experimentId={id} runs={runs} locked={world.revealed} />
          <Link href={`/experiments/${id}/settings`} className={`${buttonSecondary} self-start`}>
            Experiment settings
          </Link>
        </aside>
      </div>
    </div>
  );
}

async function DecisionLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Decision id={id} />;
}

export default function DecisionPage(props: PageProps<"/experiments/[id]">) {
  return (
    <main className="px-4 py-6 md:px-8">
      <Suspense fallback={<p className="text-muted">Loading the experiment…</p>}>
        <DecisionLoader params={props.params} />
      </Suspense>
    </main>
  );
}
