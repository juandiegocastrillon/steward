import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LatencyChart, LiftChart, RateChart, TicketsChart } from "@/components/charts";
import { Badge, Card, FlagLink, ModeBadge, SectionTitle, Slot, StatusBadge, buttonSecondary } from "@/components/ui";
import {
  getExperiment,
  latestRecommendation,
  metricsByDay,
  openAlerts,
  segmentSummary,
  ticketsByDay,
} from "@/lib/db/queries";
import {
  integer,
  metricLabel,
  pct,
  points,
  pValue,
  rate,
  segmentLabel,
  SIGNIFICANCE,
  TICKET_LABELS,
} from "@/lib/labels";
import { currentWorld } from "@/lib/session";
import { cumulativeSeries, summarize } from "@/lib/sim/series";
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

async function Review({ id }: { id: string }) {
  const { world, worldId } = await currentWorld();
  const exp = await getExperiment(worldId, id);
  if (!exp) notFound();

  const [days, segments, tickets, rec, alerts] = await Promise.all([
    metricsByDay(worldId, id),
    segmentSummary(worldId, id),
    ticketsByDay(worldId, id),
    latestRecommendation(worldId, id),
    openAlerts(worldId, id),
  ]);
  const summary = summarize(days);
  const cumulative = cumulativeSeries(days);
  const metric = metricLabel(exp.primaryMetric);
  const significant = summary.pValue < SIGNIFICANCE;
  const day = Math.min(world.day, exp.decisionDay) - exp.startDay;
  const total = exp.decisionDay - exp.startDay;

  const rateData = days.map((d) => ({
    day: d.day,
    control: d.control.users ? pctPoints(d.control.conversions / d.control.users) : 0,
    treatment: d.treatment.users ? pctPoints(d.treatment.conversions / d.treatment.users) : 0,
  }));
  const liftData = cumulative.map((c) => ({
    day: c.day,
    lift: pctPoints(c.lift),
    band: [pctPoints(c.ciLow), pctPoints(c.ciHigh)] as [number, number],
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
  const tMargin = t.users ? 1.96 * Math.sqrt((t.rate * (1 - t.rate)) / t.users) : 0;
  const target = exp.targetRate;
  const targetNote =
    target === null
      ? "No target set"
      : t.rate - tMargin >= target
        ? `Treatment at ${rate(t.rate)}: reached`
        : t.rate + tMargin < target
          ? `Treatment at ${rate(t.rate)}: short of it`
          : `Treatment at ${rate(t.rate)}: too close to call`;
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
            <Card aria-labelledby="rec" className="flex flex-col gap-3">
              <h2 id="rec" className="m-0 text-xs font-medium tracking-wider text-muted uppercase">
                Recommendation
              </h2>
              <div className="font-serif text-2xl">{rec.decision}</div>
              <div>{rec.rationale}</div>
            </Card>
          ) : (
            <Slot title="Recommendation">
              No recommendation yet. The Review agent (step 7) makes the launch, kill or extend call
              here, with its confidence and evidence.
            </Slot>
          )}

          <Card aria-labelledby="results" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <SectionTitle id="results">Results so far: {metric}</SectionTitle>
              <span className="text-xs text-muted">
                Days {days[0]?.day ?? 0} to {days.at(-1)?.day ?? 0}, all users, cumulative
              </span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
              <Tile
                label="Relative lift (treatment ÷ control − 1)"
                value={pct(summary.lift)}
                note={`${points(summary.treatment.rate - summary.control.rate)} (${rate(summary.control.rate)} → ${rate(summary.treatment.rate)}), day 0 to today`}
              />
              <Tile
                label={exp.baselineRate === null ? "Target rate" : `Target rate (baseline ${rate(exp.baselineRate)})`}
                value={target === null ? "—" : rate(target)}
                note={targetNote}
              />
              <Tile label="95% CI on the lift" value={`${pct(summary.ciLow)} to ${pct(summary.ciHigh)}`} />
              <Tile
                label="p-value"
                value={pValue(summary.pValue)}
                note={significant ? "Significant at 0.05" : "Not significant at 0.05"}
              />
              <Tile
                label="Users per arm"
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
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <RateChart
                data={rateData}
                metric={metric}
                target={target === null ? null : pctPoints(target)}
                baseline={exp.baselineRate === null ? null : pctPoints(exp.baselineRate)}
              />
              <LiftChart data={liftData} />
            </div>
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
                    <th className="py-2 font-medium">Treatment</th>
                    <th className="py-2 text-right font-medium">Relative lift</th>
                    <th className="py-2 text-right font-medium">95% CI</th>
                    <th className="py-2 text-right font-medium">p</th>
                  </tr>
                </thead>
                <tbody>
                  {[...segments, { segment: "all", ...summary }].map((s) => {
                    const sig = s.pValue < SIGNIFICANCE;
                    return (
                      <tr key={s.segment} className={`border-t border-line-soft ${s.segment === "all" ? "text-muted" : ""}`}>
                        <td className="py-2">{segmentLabel(s.segment)}</td>
                        <td>{integer(s.control.users + s.treatment.users)}</td>
                        <td>{rate(s.control.rate)}</td>
                        <td>{rate(s.treatment.rate)}</td>
                        <td className={`text-right ${sig ? "font-semibold" : ""}`}>{pct(s.lift)}</td>
                        <td className="text-right">
                          {pct(s.ciLow)} to {pct(s.ciHigh)}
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
          <Slot title="Your decision">
            {exp.mode === "auto"
              ? "This experiment runs in Auto mode: Claude may act on its own within its permissions, and asks you otherwise."
              : "This experiment runs in Ask mode, so Claude won't act on its own."}{" "}
            Agree or Override arrives with the Review agent in step 7.
          </Slot>
          <section className="flex flex-col gap-2 rounded-2xl bg-panel px-5 py-4">
            <div className="font-semibold">Monitor alerts</div>
            {alerts.length === 0 ? (
              <div className="text-[13px] text-muted">None. The Monitor agent arrives in step 6.</div>
            ) : (
              alerts.map((a) => (
                <div key={a.id} className="rounded-[10px] bg-white px-3 py-2 text-[13px]">
                  <span className="font-medium">{a.severity}</span> · {a.summary}
                </div>
              ))
            )}
          </section>
          <Slot title="Agent panel">
            When you run Monitor or Review, each tool call Claude makes streams in here.
          </Slot>
          <Link href={`/experiments/${id}/settings`} className={`${buttonSecondary} self-start`}>
            Experiment settings
          </Link>
        </aside>
      </div>
    </div>
  );
}

async function ReviewLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Review id={id} />;
}

export default function ReviewPage(props: PageProps<"/experiments/[id]">) {
  return (
    <main className="px-4 py-6 md:px-8">
      <Suspense fallback={<p className="text-muted">Loading the experiment…</p>}>
        <ReviewLoader params={props.params} />
      </Suspense>
    </main>
  );
}
