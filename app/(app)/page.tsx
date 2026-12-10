import Link from "next/link";
import { Suspense } from "react";
import { AlertList } from "@/components/alert-list";
import { Badge, FlagLink, ModeBadge, SectionTitle, StatusBadge, buttonPrimary } from "@/components/ui";
import { latestRecommendations, listExperiments, openAlerts, type ExperimentListItem } from "@/lib/db/queries";
import { decisionLabel, longDate, metricLabel, points, pValue, rate, SIGNIFICANCE } from "@/lib/labels";
import { currentWorld } from "@/lib/session";

function Progress({ e, day }: { e: ExperimentListItem; day: number }) {
  const total = e.decisionDay - e.startDay;
  const ran = Math.min(day, e.decisionDay) - e.startDay;
  return (
    <span>
      Day {ran} of {total}
    </span>
  );
}

function Result({ e }: { e: ExperimentListItem }) {
  const significant = e.pValue < SIGNIFICANCE;
  return (
    <span>
      {metricLabel(e.primaryMetric)} <strong>{rate(e.treatmentRate)}</strong>
      {e.targetRate !== null && <span className="text-muted"> vs {rate(e.targetRate)} target</span>}
      {" · "}
      {points(e.treatmentRate - e.controlRate)} vs control{" "}
      <span className="text-muted">
        ({significant ? pValue(e.pValue) : e.status === "running" ? "not yet significant" : "not significant"})
      </span>
    </span>
  );
}

function MonitorCell({ e }: { e: ExperimentListItem }) {
  if (e.openAlerts > 0)
    return <span className="text-clay-ink">{e.openAlerts === 1 ? "1 open alert" : `${e.openAlerts} open alerts`}</span>;
  return <span className="text-muted">No alerts</span>;
}

function RecLine({ rec }: { rec?: { decision: string; segment: string | null; predictedRate90d: number; predictedLow: number; predictedHigh: number; confidence: number; userResponse: string; acted: boolean } }) {
  if (!rec) return <div className="text-[13px] text-muted">No call yet.</div>;
  return (
    <div className="text-[13px]">
      Claude: <strong>{decisionLabel(rec.decision, rec.segment)}</strong> · predicts {rate(rec.predictedRate90d)} at 90
      days ({rate(rec.predictedLow)} to {rate(rec.predictedHigh)}) · confidence {Math.round(rec.confidence * 100)}%
      <span className="text-muted">
        {" "}
        · {rec.acted ? "applied" : rec.userResponse === "pending" ? "waiting on you" : rec.userResponse === "agree" ? "you agreed" : "you overrode it"}
      </span>
    </div>
  );
}

async function Home() {
  const { world, worldId } = await currentWorld();
  const [list, alerts, recs] = await Promise.all([
    listExperiments(worldId),
    openAlerts(worldId),
    latestRecommendations(worldId),
  ]);
  const ready = list.filter((e) => e.status === "ready_for_review");
  const running = list.filter((e) => e.status === "running");
  const decided = list.filter((e) => e.status !== "running" && e.status !== "ready_for_review");
  const names = new Map(list.map((e) => [e.id, e.name]));

  return (
    <div className="flex flex-wrap content-start gap-7">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <header className="flex flex-col gap-2.5">
          <div className="text-xs tracking-wider text-muted uppercase">Fieldnote · Growth experiments</div>
          <h1 className="m-0 font-serif text-3xl leading-tight font-medium">
            Six experiments, each with a call to make
          </h1>
          <div className="text-muted">
            Today is {longDate(world.simDate)}. Every test started on day 0 with a 50/50 split; each
            has a decision date, when Claude predicts the 90-day result and makes the call: launch,
            extend, tweak, stop or ask.
          </div>
        </header>

        {ready.length > 0 && (
          <section aria-labelledby="ready" className="flex flex-col gap-3">
            <SectionTitle id="ready">Ready for a decision · {ready.length}</SectionTitle>
            {ready.map((e) => (
              <article key={e.id} className="flex flex-col gap-2.5 rounded-[14px] border border-line bg-white px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="clay">Decision point · day {e.decisionDay - e.startDay}</Badge>
                  <ModeBadge mode={e.mode} />
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <div className="text-base font-semibold">{e.name}</div>
                  <FlagLink experimentId={e.id} flagKey={e.flagKey} />
                </div>
                <div>
                  <Result e={e} />
                </div>
                <RecLine rec={recs.get(e.id)} />
                <div className="flex flex-wrap items-center gap-2.5">
                  <Link href={`/experiments/${e.id}`} className={buttonPrimary}>
                    Open decision
                  </Link>
                </div>
              </article>
            ))}
          </section>
        )}

        <section aria-labelledby="running" className="flex flex-col gap-3">
          <SectionTitle id="running">Running · {running.length}</SectionTitle>
          {running.length === 0 ? (
            <p className="m-0 text-muted">Nothing running.</p>
          ) : (
            <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="px-4 py-3 font-medium">Experiment</th>
                    <th className="p-3 font-medium">Mode</th>
                    <th className="p-3 font-medium">Progress</th>
                    <th className="p-3 font-medium">Primary metric</th>
                    <th className="px-4 py-3 font-medium">Monitor</th>
                  </tr>
                </thead>
                <tbody>
                  {running.map((e) => (
                    <tr key={e.id} className="border-t border-line-soft">
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <Link href={`/experiments/${e.id}`} className="font-medium">
                            {e.name}
                          </Link>
                          <FlagLink experimentId={e.id} flagKey={e.flagKey} label="" />
                        </div>
                      </td>
                      <td className="p-3">
                        <ModeBadge mode={e.mode} />
                      </td>
                      <td className="p-3">
                        <Progress e={e} day={world.day} />
                      </td>
                      <td className="p-3">
                        <Result e={e} />
                      </td>
                      <td className="px-4 py-3">
                        <MonitorCell e={e} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {decided.length > 0 && (
          <section aria-labelledby="decided" className="flex flex-col gap-3">
            <SectionTitle id="decided">Decided · {decided.length}</SectionTitle>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
              {decided.map((e) => (
                <Link
                  key={e.id}
                  href={`/experiments/${e.id}`}
                  className="flex flex-col gap-1.5 rounded-xl border border-line bg-white px-4 py-3.5 no-underline"
                >
                  <span className="font-medium">{e.name}</span>
                  <StatusBadge status={e.status} />
                  <RecLine rec={recs.get(e.id)} />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      <aside id="monitors" aria-labelledby="feed" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
        <SectionTitle id="feed">Monitor feed</SectionTitle>
        <div className="text-xs text-muted">
          Monitor watches each running test and flags only with evidence. Its alerts are scripted
          for this demo.
        </div>
        {alerts.length === 0 ? (
          <div className="rounded-xl bg-panel px-4 py-3.5 text-muted">No alerts yet.</div>
        ) : (
          <AlertList alerts={alerts.map((a) => ({ ...a, experimentName: names.get(a.experimentId) }))} />
        )}
      </aside>
    </div>
  );
}

export default function HomePage() {
  return (
    <main className="px-4 py-7 md:px-8">
      <Suspense fallback={<p className="text-muted">Loading experiments…</p>}>
        <Home />
      </Suspense>
    </main>
  );
}
