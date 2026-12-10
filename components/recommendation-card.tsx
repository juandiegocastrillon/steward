import { RespondForm } from "@/components/respond-form";
import { Badge, Card } from "@/components/ui";
import type { Recommendation } from "@/lib/db/queries";
import { decisionLabel, metricLabel, rate } from "@/lib/labels";
import type { Check, Checks } from "@/lib/mock/types";

// The decision agent's call, prediction first: the predicted 90-day rate against
// baseline and target, then the call and confidence, the three layers of checks,
// evidence, risks, what would change its mind, and Agree / Override.

const MARK: Record<Check["status"], { sign: string; tone: string; label: string }> = {
  pass: { sign: "✓", tone: "text-moss-ink", label: "Pass" },
  warn: { sign: "!", tone: "text-clay-ink", label: "Warning" },
  fail: { sign: "✕", tone: "text-clay-ink font-semibold", label: "Fail" },
};

const LAYERS: { key: keyof Checks; title: string; note: string }[] = [
  { key: "rules", title: "Rules", note: "Workspace and experiment rules" },
  { key: "traps", title: "Traps", note: "Peeking, novelty, segments, split" },
  { key: "outside", title: "Outside signals", note: "Tickets, latency, revenue" },
];

function CheckList({ checks }: { checks: Check[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
      {checks.map((c, i) => (
        <li key={i} className="flex gap-2">
          <span aria-label={MARK[c.status].label} className={`w-3 shrink-0 text-center ${MARK[c.status].tone}`}>
            {MARK[c.status].sign}
          </span>
          <span>
            <span className="font-medium">{c.name}</span> <span className="text-muted">· {c.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-[13px] font-medium">{title}</div>
      <ul className="m-0 flex flex-col gap-1 pl-5 text-[13px]">
        {items.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

export function RecommendationCard({
  rec,
  primaryMetric,
  baselineRate,
  targetRate,
  whoToAsk,
  locked,
}: {
  rec: Recommendation;
  primaryMetric: string;
  baselineRate: number | null;
  targetRate: number | null;
  whoToAsk: string;
  locked: boolean;
}) {
  const checks = rec.checks as Checks;
  const predicted = rec.predictedRate90d;
  const vsTarget =
    targetRate === null
      ? null
      : rec.predictedLow >= targetRate
        ? "reaches the target"
        : rec.predictedHigh < targetRate
          ? "falls short of the target"
          : "may or may not reach the target";
  const pending = rec.userResponse === "pending";

  return (
    <Card aria-labelledby="rec" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rec" className="m-0 text-xs font-medium tracking-wider text-muted uppercase">
          Claude&apos;s recommendation · day {rec.simDay}
        </h2>
        <Badge tone="plain">Scripted for this demo</Badge>
      </div>

      <div className="flex flex-col gap-1">
        <div className="text-[13px] text-muted">Predicted {metricLabel(primaryMetric).toLowerCase()} at 90 days, if you follow the call</div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-serif text-[34px] leading-none">
            {baselineRate !== null && <span className="text-muted">{rate(baselineRate)} → </span>}
            {rate(predicted)}
          </span>
          <span className="text-[13px] text-muted">
            95% interval {rate(rec.predictedLow)} to {rate(rec.predictedHigh)}
            {targetRate !== null && (
              <>
                {" "}
                · target {rate(targetRate)}: {vsTarget}
              </>
            )}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line-soft pt-3">
        <span className="font-serif text-2xl">{decisionLabel(rec.decision, rec.segment)}</span>
        <span className="text-[13px] text-muted">Confidence {Math.round(rec.confidence * 100)}%</span>
        {rec.acted && <Badge tone="moss">Applied to the flag</Badge>}
      </div>
      {rec.tweak && <div className="text-[13px]">Tweak: {rec.tweak}</div>}
      <p className="m-0">{rec.rationale}</p>

      <div className="grid grid-cols-1 gap-4 rounded-xl bg-panel px-4 py-3.5 lg:grid-cols-3">
        {LAYERS.map((l) => (
          <div key={l.key} className="flex flex-col gap-2">
            <div>
              <div className="text-[13px] font-semibold">{l.title}</div>
              <div className="text-xs text-muted">{l.note}</div>
            </div>
            <CheckList checks={checks[l.key] ?? []} />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <List title="Evidence" items={(rec.evidence as string[]) ?? []} />
        <List title="Risks" items={(rec.risks as string[]) ?? []} />
      </div>
      <div className="flex flex-col gap-1">
        <div className="text-[13px] font-medium">What would change my mind</div>
        <div className="text-[13px]">{rec.whatWouldChangeMyMind}</div>
      </div>

      <div className="border-t border-line-soft pt-3">
        {pending ? (
          <RespondForm recommendationId={rec.id} whoToAsk={whoToAsk} acted={rec.acted} locked={locked} />
        ) : (
          <div className="text-[13px]">
            {rec.userResponse === "agree" ? "You agreed" : "You overrode it"}
            {rec.overrideReason && <span className="text-muted">: “{rec.overrideReason}”</span>}
          </div>
        )}
      </div>
    </Card>
  );
}
