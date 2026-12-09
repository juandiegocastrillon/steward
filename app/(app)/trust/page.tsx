import Link from "next/link";
import { Suspense } from "react";
import { CalibrationChart, type CalPoint } from "@/components/trust-charts";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { auditRows, liveComparison, type AuditRow } from "@/lib/db/trust-queries";
import { decisionLabel, metricLabel, pValue, rate } from "@/lib/labels";
import { BACKTEST } from "@/lib/mock/backtest";
import { currentWorld } from "@/lib/session";
import { backtestCalls, backtestSummary, calibration, OVERRIDE_KILL_LINE, share } from "@/lib/trust";

// Trust analytics: the Audit of every call, the track record, team agreement,
// override rate, calibration, Claude against "ship if p<0.05", and the backtest.

const pctOf = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "—");

function Tile({ label, value, note, tone }: { label: string; value: string; note: React.ReactNode; tone?: "warn" }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-xl border border-line bg-white px-4 py-3.5">
      <div className="text-xs text-muted">{label}</div>
      <div className={`font-serif text-[28px] leading-tight ${tone === "warn" ? "text-clay-ink" : ""}`}>{value}</div>
      <div className="text-xs text-muted">{note}</div>
    </div>
  );
}

const SCORE: Record<string, React.ReactNode> = {
  correct: <Badge tone="moss">Right</Badge>,
  wrong: <Badge tone="clay">Wrong</Badge>,
  not_scored: <span className="text-xs text-muted">Earlier call</span>,
};

function response(r: AuditRow) {
  if (r.userResponse === "agree") return "Agreed";
  if (r.userResponse === "override") return `Overrode: “${r.overrideReason ?? ""}”`;
  return r.acted ? "Applied by Claude" : "No answer";
}

function AuditTable({ rows, revealed }: { rows: AuditRow[]; revealed: boolean }) {
  if (!rows.length) return <p className="m-0 text-muted">No calls yet. Advance to a decision date or ask Claude on a Decision page.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] border-collapse text-[13px]">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className="py-2 pr-3 font-medium">Experiment · day</th>
            <th className="py-2 pr-3 font-medium">Predicted at 90 days</th>
            <th className="py-2 pr-3 font-medium">Call · confidence</th>
            <th className="py-2 pr-3 font-medium">Acted</th>
            <th className="py-2 pr-3 font-medium">Team</th>
            <th className="py-2 pr-3 font-medium">Measured 30 / 90 days</th>
            <th className="py-2 font-medium">Score</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line-soft align-top">
              <td className="py-2 pr-3">
                <Link href={`/experiments/${r.experimentId}`}>{r.experimentName}</Link>
                <span className="text-muted"> · day {r.simDay}</span>
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-muted">Steps</summary>
                  <ol className="mt-1 mb-0 pl-5 font-mono text-[11px]">
                    {r.steps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                </details>
              </td>
              <td className="py-2 pr-3">
                {rate(r.predictedRate90d)}{" "}
                <span className="text-xs text-muted">
                  ({rate(r.predictedLow)} to {rate(r.predictedHigh)})
                </span>
                <div className="text-xs text-muted">{metricLabel(r.primaryMetric)}</div>
              </td>
              <td className="py-2 pr-3">
                {decisionLabel(r.decision, r.segment)}
                <span className="text-muted"> · {Math.round(r.confidence * 100)}%</span>
              </td>
              <td className="py-2 pr-3">{r.acted ? "Yes" : "No"}</td>
              <td className="max-w-[220px] py-2 pr-3">{response(r)}</td>
              <td className="py-2 pr-3">
                {revealed && r.measuredRate90d !== null ? (
                  <>
                    {r.measuredRate30d !== null ? rate(r.measuredRate30d) : "—"} / {rate(r.measuredRate90d)}
                    <div className={`text-xs ${r.withinInterval ? "text-moss-ink" : "text-clay-ink"}`}>
                      {r.withinInterval ? "Inside the predicted interval" : "Outside the predicted interval"}
                    </div>
                  </>
                ) : (
                  <span className="text-muted">After Skip 90 days</span>
                )}
              </td>
              <td className="py-2">{revealed && r.score ? SCORE[r.score] : <span className="text-muted">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Trust() {
  const { world, worldId } = await currentWorld();
  const revealed = world.revealed;
  const [rows, live] = await Promise.all([auditRows(worldId), liveComparison(worldId, revealed)]);
  const bt = backtestSummary();

  const scored = rows.filter((r) => r.score === "correct" || r.score === "wrong");
  const right = scored.filter((r) => r.score === "correct").length;
  const answered = rows.filter((r) => r.userResponse !== "pending");
  const agreed = answered.filter((r) => r.userResponse === "agree").length;
  const overridden = answered.length - agreed;
  const overrideRate = share(overridden, answered.length);
  const measured = rows.filter((r) => r.withinInterval !== null);

  const liveCalls = revealed ? scored.map((r) => ({ confidence: r.confidence, right: r.score === "correct" })) : [];
  const toPoints = (calls: { confidence: number; right: boolean }[]): CalPoint[] =>
    calibration(calls).map((p) => ({ x: p.confidence * 100, y: p.right * 100, n: p.n, label: p.label }));
  const claudePoints = toPoints([...backtestCalls("claude"), ...liveCalls]);
  const teamPoints = toPoints(backtestCalls("team"));

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="text-xs tracking-wider text-muted uppercase">Fieldnote · Growth experiments</div>
        <h1 className="m-0 font-serif text-3xl font-medium">Trust analytics</h1>
        <div className="max-w-[820px] text-muted">
          Was Claude right, did the team agree, and is it calibrated? Live calls are scored against the
          measured result after Skip 90 days; the backtest replays {bt.n} past Fieldnote experiments with
          known outcomes. Claude&apos;s responses are scripted for this demo.
        </div>
        {!revealed && (
          <div className="rounded-xl bg-sky-soft px-4 py-3 text-[13px] text-sky-ink">
            Live scores appear after Skip 90 days. Until then, the Audit lists the calls and how the team answered.
          </div>
        )}
      </header>

      <section aria-label="Headline numbers" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <Tile
          label="Track record (live)"
          value={revealed ? pctOf(right, scored.length) : "—"}
          note={revealed ? `${right} of ${scored.length} decision-date calls right` : "After Skip 90 days"}
        />
        <Tile
          label="Team agreement"
          value={pctOf(agreed, answered.length)}
          note={`${agreed} of ${answered.length} answered calls agreed`}
        />
        <Tile
          label="Override rate"
          value={pctOf(overridden, answered.length)}
          tone={overrideRate > OVERRIDE_KILL_LINE ? "warn" : undefined}
          note={`Kill line ${Math.round(OVERRIDE_KILL_LINE * 100)}%: above it, Claude isn't earning trust`}
        />
        <Tile
          label="Predictions inside their interval"
          value={revealed ? pctOf(measured.filter((r) => r.withinInterval).length, measured.length) : "—"}
          note={revealed ? `${measured.filter((r) => r.withinInterval).length} of ${measured.length} calls, measured at 90 days` : "After Skip 90 days"}
        />
      </section>

      <Card aria-labelledby="audit" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <SectionTitle id="audit">Audit · every call Claude made</SectionTitle>
          <span className="text-xs text-muted">Only each experiment&apos;s latest call is scored; earlier extends are kept for the record</span>
        </div>
        <AuditTable rows={rows} revealed={revealed} />
        <p className="m-0 text-xs text-muted">
          Measured rates are what the primary metric did if the call was followed. For a stopped experiment
          that comes from the simulation&apos;s truth; a real product would keep a small holdback to measure it.
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card aria-labelledby="live" className="flex flex-col gap-3">
          <SectionTitle id="live">Claude vs “ship if p&lt;0.05” on the six live tests</SectionTitle>
          {live ? (
            <>
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="py-2 font-medium">Experiment</th>
                    <th className="py-2 font-medium">p&lt;0.05 on decision day</th>
                    <th className="py-2 font-medium">Claude</th>
                  </tr>
                </thead>
                <tbody>
                  {live.map((l) => (
                    <tr key={l.id} className="border-t border-line-soft">
                      <td className="py-2">{l.name}</td>
                      <td className={`py-2 ${l.p05Right ? "" : "text-clay-ink"}`}>
                        {l.p05 === "launch" ? "Ship" : "Don't ship"} <span className="text-xs text-muted">({pValue(l.pValue)})</span>
                        {l.p05Right ? " ✓" : " ✕"}
                      </td>
                      <td className={`py-2 ${l.claudeRight ? "" : "text-clay-ink"}`}>
                        {l.claude ? decisionLabel(l.claude.decision, l.claude.segment) : "No call"}
                        {l.claudeRight ? " ✓" : " ✕"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-[13px]">
                Right: Claude <strong>{live.filter((l) => l.claudeRight).length} of 6</strong>, p&lt;0.05{" "}
                <strong>{live.filter((l) => l.p05Right).length} of 6</strong>.
              </div>
            </>
          ) : (
            <p className="m-0 text-muted">After Skip 90 days.</p>
          )}
        </Card>

        <Card aria-labelledby="cal" className="flex flex-col gap-3">
          <SectionTitle id="cal">Calibration</SectionTitle>
          <CalibrationChart claude={claudePoints} team={teamPoints} />
          <p className="m-0 text-xs text-muted">
            Claude: {bt.n} backtest calls{liveCalls.length ? ` plus ${liveCalls.length} live` : ""}; team: {bt.n} backtest calls.
            Few calls per bucket, so read the shape, not the decimals.
          </p>
        </Card>
      </div>

      <Card aria-labelledby="backtest" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <SectionTitle id="backtest">Backtest · {bt.n} past Fieldnote experiments</SectionTitle>
          <div className="text-[13px] text-muted">
            Each with a known 90-day outcome: the team&apos;s call, the “ship if p&lt;0.05” rule, and Claude&apos;s scripted call on the
            same decision-day data.
          </div>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
          <Tile label="Calls right" value={`${bt.claude.right} / ${bt.n}`} note={`Team ${bt.team.right}, p<0.05 ${bt.p05.right}`} />
          <Tile
            label="Prediction error at 90 days"
            value={`${(bt.claude.mae * 100).toFixed(2)} pts`}
            note={`Team ${(bt.team.mae * 100).toFixed(2)} pts (mean absolute error)`}
          />
          <Tile
            label="Rolled-back launches stopped"
            value={`${bt.claude.caught} of ${bt.p05.reversed}`}
            note={`Of the launches p<0.05 approved that were later reversed (${Math.round(bt.reversalBaseRate * 100)}% of its ${bt.p05.launches} launches)`}
          />
          <Tile
            label="False alarms"
            value={`${bt.claude.blockedGood} of ${bt.claude.goodLaunches}`}
            note={`Good launches held back; p<0.05 ${bt.p05.blockedGood} of ${bt.p05.goodLaunches}`}
          />
          <Tile
            label="Calibration (Brier score)"
            value={bt.claude.brier.toFixed(3)}
            note={`Team ${bt.team.brier.toFixed(3)}; lower is better`}
          />
        </div>
        <details className="rounded-xl border border-line-soft px-4 py-3">
          <summary className="cursor-pointer text-[13px] font-medium">All {bt.n} past experiments</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="py-2 font-medium">Experiment</th>
                  <th className="py-2 font-medium">Held up</th>
                  <th className="py-2 font-medium">p&lt;0.05</th>
                  <th className="py-2 font-medium">Team</th>
                  <th className="py-2 font-medium">Claude</th>
                  <th className="py-2 font-medium">Claude predicted</th>
                  <th className="py-2 font-medium">Measured at 90 days</th>
                </tr>
              </thead>
              <tbody>
                {BACKTEST.map((e) => {
                  const mark = (c: string) => (c === e.truth ? "" : "text-clay-ink");
                  const word = (c: string) => (c === "launch" ? "Ship" : "Don't ship");
                  return (
                    <tr key={e.id} className="border-t border-line-soft">
                      <td className="py-1.5">
                        {e.name} <span className="text-xs text-muted">· {e.tags.join(", ")}</span>
                      </td>
                      <td className="py-1.5">{word(e.truth)}</td>
                      <td className={`py-1.5 ${mark(e.p05)}`}>{word(e.p05)}</td>
                      <td className={`py-1.5 ${mark(e.team.call)}`}>
                        {word(e.team.call)} <span className="text-xs text-muted">{Math.round(e.team.confidence * 100)}%</span>
                      </td>
                      <td className={`py-1.5 ${mark(e.claude.call)}`}>
                        {word(e.claude.call)} <span className="text-xs text-muted">{Math.round(e.claude.confidence * 100)}%</span>
                      </td>
                      <td className="py-1.5">
                        {rate(e.claude.predicted)} <span className="text-xs text-muted">({rate(e.claude.low)} to {rate(e.claude.high)})</span>
                      </td>
                      <td className="py-1.5">
                        {rate(e.measured90d)} <span className="text-xs text-muted">from {rate(e.baseline)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </Card>
    </div>
  );
}

export default function TrustPage() {
  return (
    <main className="px-4 py-6 md:px-8">
      <Suspense fallback={<p className="text-muted">Loading Trust analytics…</p>}>
        <Trust />
      </Suspense>
    </main>
  );
}
