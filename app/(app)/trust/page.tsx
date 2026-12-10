import Link from "next/link";
import { Suspense } from "react";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { listWorkspaceRules } from "@/lib/db/queries";
import { auditRows, liveKinds, liveTruth, type AuditRow } from "@/lib/db/trust-queries";
import { decisionLabel, metricLabel, rate } from "@/lib/labels";
import { BACKTEST } from "@/lib/mock/backtest";
import { currentWorld } from "@/lib/session";
import {
  AUTO_MIN_EXPERIMENTS,
  AUTO_MIN_SHARE,
  OVERRIDE_KILL_LINE,
  outcomeOf,
  pastOutcome,
  recordByTag,
  recordOf,
  share,
  verdictFor,
  type Outcome,
  type Verdict,
} from "@/lib/trust";

// Trust analytics, for the PM's question "can I let Claude act on its own here?":
// the track record by kind of experiment with a suggestion for each, what Claude
// caught and missed, overrides and who was right, the Audit, and the past experiments.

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

const VERDICT: Record<Verdict, React.ReactNode> = {
  auto: <Badge tone="moss">Ready for Auto</Badge>,
  ask: <Badge tone="clay">Keep Ask</Badge>,
  rule: <Badge tone="sky">Ask: workspace rule</Badge>,
  thin: <Badge>Too few to tell</Badge>,
};

const VERDICT_NOTE: Record<Verdict, string> = {
  auto: `Right on at least ${Math.round(AUTO_MIN_SHARE * 100)}% of ${AUTO_MIN_EXPERIMENTS}+ past experiments`,
  ask: `Right on under ${Math.round(AUTO_MIN_SHARE * 100)}% of past experiments`,
  rule: "A workspace rule keeps these on Ask",
  thin: `Fewer than ${AUTO_MIN_EXPERIMENTS} past experiments`,
};

type Named = { name: string; live: boolean };

function NameList({ title, items, tone, empty }: { title: string; items: Named[]; tone?: "warn"; empty: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className={`text-[13px] font-medium ${tone === "warn" ? "text-clay-ink" : ""}`}>
        {title} <span className="text-muted">· {items.length}</span>
      </div>
      {items.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
          {items.map((i) => (
            <li key={`${i.live}-${i.name}`}>
              {i.name} {i.live ? <Badge tone="iris">Live</Badge> : <span className="text-xs text-muted">past</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[13px] text-muted">{empty}</p>
      )}
    </div>
  );
}

const kindLabel = (tag: string) => (tag.length <= 2 ? tag.toUpperCase() : tag[0].toUpperCase() + tag.slice(1));

const ships = (decision: string) => decision === "launch" || decision === "launch_to_segment";
const truthShips = (correctCall: string) => correctCall.split("|").some((c) => c.startsWith("launch"));

async function Trust() {
  const { world, worldId } = await currentWorld();
  const revealed = world.revealed;
  const [rows, truth, kinds, rules] = await Promise.all([
    auditRows(worldId),
    liveTruth(worldId, revealed),
    liveKinds(worldId),
    listWorkspaceRules(worldId),
  ]);
  const past = recordOf();

  // Live: only each experiment's latest call is scored.
  const scored = rows.filter((r) => r.score === "correct" || r.score === "wrong");
  const right = scored.filter((r) => r.score === "correct").length;
  const answered = rows.filter((r) => r.userResponse !== "pending");
  const overrides = answered.filter((r) => r.userResponse === "override");
  const overrideRate = share(overrides.length, answered.length);
  const scoredOverrides = overrides.filter((r) => r.score === "correct" || r.score === "wrong");
  const teamRightOnOverrides = scoredOverrides.filter((r) => r.score === "wrong").length;

  // Ship / don't-ship outcomes, past and (once revealed) live.
  const outcomes: Record<Outcome, Named[]> = { stopped_bad: [], shipped_bad: [], held_back_good: [], shipped_good: [] };
  for (const e of BACKTEST) outcomes[pastOutcome(e)].push({ name: e.name, live: false });
  for (const r of scored) {
    const t = truth.get(r.experimentId);
    if (t) outcomes[outcomeOf(ships(r.decision), truthShips(t))].push({ name: r.experimentName, live: true });
  }
  for (const k of Object.keys(outcomes) as Outcome[]) outcomes[k].sort((a, b) => Number(b.live) - Number(a.live));
  const bad = outcomes.stopped_bad.length + outcomes.shipped_bad.length;

  // By kind of experiment (each experiment's first tag): the backtest record, the
  // live record, and the suggestion.
  const pastByTag = new Map(recordByTag().map((r) => [r.tag, r]));
  const tags = [...new Set([...BACKTEST, ...kinds].map((e) => e.tags[0]).filter(Boolean))];
  const byKind = tags
    .map((tag) => {
      const live = scored.filter((r) => r.tags.includes(tag));
      return {
        tag,
        past: pastByTag.get(tag) ?? null,
        liveRight: live.filter((r) => r.score === "correct").length,
        liveN: live.length,
        experiments: kinds.filter((k) => k.tags.includes(tag)),
        verdict: verdictFor(tag, rules),
      };
    })
    .sort((a, b) => (b.past?.n ?? 0) - (a.past?.n ?? 0) || a.tag.localeCompare(b.tag));

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <div className="text-xs tracking-wider text-muted uppercase">Fieldnote · Growth experiments</div>
        <h1 className="m-0 font-serif text-3xl font-medium">Trust analytics</h1>
        <div className="max-w-[820px] text-muted">
          Can you let Claude act on its own? Here is how its calls held up at 90 days: on {past.n} past Fieldnote
          experiments with known outcomes, and on the live ones once you Skip 90 days. Claude&apos;s responses are
          scripted for this demo.
        </div>
        {!revealed && (
          <div className="rounded-xl bg-sky-soft px-4 py-3 text-[13px] text-sky-ink">
            Live results appear after Skip 90 days. Until then, the record below is the past experiments, and the Audit
            lists the live calls and how the team answered.
          </div>
        )}
      </header>

      <section aria-label="Headline numbers" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
        <Tile
          label="Held up at 90 days (live)"
          value={revealed ? `${right} of ${scored.length}` : "—"}
          note={revealed ? "Decision-date calls that turned out right" : "After Skip 90 days"}
        />
        <Tile
          label="Held up at 90 days (past)"
          value={`${past.claudeRight} of ${past.n}`}
          note={`The team's own calls: ${past.teamRight} of ${past.n}`}
        />
        <Tile
          label="Claude right when you disagreed"
          value={`${past.claudeWonDisagreements} of ${past.disagreed}`}
          note="Past experiments where Claude's call and the team's differed"
        />
        <Tile
          label="Overrides (live)"
          value={pctOf(overrides.length, answered.length)}
          tone={overrideRate > OVERRIDE_KILL_LINE ? "warn" : undefined}
          note={
            revealed && scoredOverrides.length
              ? `${overrides.length} of ${answered.length} answered; the team was right on ${teamRightOnOverrides} of ${scoredOverrides.length}`
              : `${overrides.length} of ${answered.length} answered. Above ${Math.round(OVERRIDE_KILL_LINE * 100)}%, Claude isn't earning trust`
          }
        />
      </section>

      <Card aria-labelledby="kinds" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <SectionTitle id="kinds">By kind of experiment</SectionTitle>
          <div className="text-[13px] text-muted">
            Where Claude&apos;s record is strong enough to let it act on its own. Setup suggests Auto on the same terms.
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 pr-3 font-medium">Kind</th>
                <th className="py-2 pr-3 font-medium">Past: Claude right</th>
                <th className="py-2 pr-3 font-medium">Past: team right</th>
                <th className="py-2 pr-3 font-medium">Live: Claude right</th>
                <th className="py-2 pr-3 font-medium">Live experiments</th>
                <th className="py-2 font-medium">Suggestion</th>
              </tr>
            </thead>
            <tbody>
              {byKind.map((k) => (
                <tr key={k.tag} className="border-t border-line-soft align-top">
                  <td className="py-2 pr-3 font-medium">{kindLabel(k.tag)}</td>
                  <td className="py-2 pr-3">{k.past ? `${k.past.claudeRight} of ${k.past.n}` : <span className="text-muted">None</span>}</td>
                  <td className="py-2 pr-3">{k.past ? `${k.past.teamRight} of ${k.past.n}` : <span className="text-muted">None</span>}</td>
                  <td className="py-2 pr-3">
                    {!k.experiments.length ? (
                      <span className="text-muted">None</span>
                    ) : revealed && k.liveN ? (
                      `${k.liveRight} of ${k.liveN}`
                    ) : (
                      <span className="text-muted">After Skip 90 days</span>
                    )}
                  </td>
                  <td className="py-2 pr-3">
                    {k.experiments.length ? (
                      k.experiments.map((e, i) => (
                        <span key={e.id}>
                          {i > 0 && ", "}
                          <Link href={`/experiments/${e.id}/settings`}>{e.name}</Link>{" "}
                          <span className="text-xs text-muted">({e.mode === "auto" ? "Auto" : "Ask"})</span>
                        </span>
                      ))
                    ) : (
                      <span className="text-muted">None</span>
                    )}
                  </td>
                  <td className="py-2">
                    {VERDICT[k.verdict]}
                    <div className="mt-0.5 text-xs text-muted">{VERDICT_NOTE[k.verdict]}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card aria-labelledby="caught" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <SectionTitle id="caught">What Claude caught and missed</SectionTitle>
          <div className="text-[13px] text-muted">
            In ship / don&apos;t-ship terms, against what held up at 90 days. Of {bad} ideas that didn&apos;t hold up, Claude
            stopped {outcomes.stopped_bad.length}.{!revealed && " Live experiments join after Skip 90 days."}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <NameList title="Bad ideas stopped" items={outcomes.stopped_bad} empty="None." />
          <NameList title="Bad ideas shipped" items={outcomes.shipped_bad} tone="warn" empty="None." />
          <NameList title="Good ideas held back" items={outcomes.held_back_good} tone="warn" empty="None." />
        </div>
      </Card>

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

      <Card aria-labelledby="backtest" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <SectionTitle id="backtest">Past experiments · {past.n} with known outcomes</SectionTitle>
          <div className="text-[13px] text-muted">
            The team&apos;s call and Claude&apos;s scripted call on the same decision-day data, against what held up at 90 days.
          </div>
        </div>
        <details className="rounded-xl border border-line-soft px-4 py-3">
          <summary className="cursor-pointer text-[13px] font-medium">All {past.n} past experiments</summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="py-2 font-medium">Experiment</th>
                  <th className="py-2 font-medium">Held up</th>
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
