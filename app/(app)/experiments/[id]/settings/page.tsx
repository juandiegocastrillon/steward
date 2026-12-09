import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SettingsForm } from "@/components/settings-form";
import { DECISION_DAY_MAX, DECISION_DAY_MIN, GUARDRAILS, type Settings } from "@/lib/experiments";
import { forcedAsk, rulesFor } from "@/lib/experiments";
import { getExperiment, listFlags, listWorkspaceRules } from "@/lib/db/queries";
import { metricLabel, rate, shortDate } from "@/lib/labels";
import { currentWorld } from "@/lib/session";
import { autoSuggestion } from "@/lib/trust";
import { dayToDate } from "@/lib/sim/clock";

async function Setup({ id }: { id: string }) {
  const { world, worldId } = await currentWorld();
  const [exp, flags, allRules] = await Promise.all([
    getExperiment(worldId, id),
    listFlags(worldId),
    listWorkspaceRules(worldId),
  ]);
  if (!exp) notFound();
  const rules = rulesFor(allRules, exp.tags);
  const forced = forcedAsk(allRules, exp.tags);
  const suggestion = autoSuggestion(exp.tags, allRules);

  const initial: Settings = {
    mode: exp.mode === "auto" ? "auto" : "ask",
    auto_permissions: exp.autoPermissions,
    auto_confidence_threshold: exp.autoConfidenceThreshold,
    guardrails: GUARDRAILS.filter((g) => exp.guardrails.includes(g)),
    baseline_rate: exp.baselineRate,
    target_rate: exp.targetRate ?? 0,
    decision_day: exp.decisionDay,
    flag_key: exp.flagKey,
    context_for_claude: exp.contextForClaude,
    who_to_ask: exp.whoToAsk,
  };
  const decisionDays = [];
  for (let d = DECISION_DAY_MIN; d <= DECISION_DAY_MAX; d++) {
    decisionDays.push({ day: d, label: `Day ${d} · ${shortDate(dayToDate(d))}` });
  }

  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-5">
      <div className="text-[13px] text-muted">
        <Link href="/" className="text-muted">
          Experiments
        </Link>{" "}
        /{" "}
        <Link href={`/experiments/${id}`} className="text-muted">
          {exp.name}
        </Link>{" "}
        / Settings
      </div>
      <header className="flex flex-col gap-1.5">
        <h1 className="m-0 font-serif text-[32px] font-medium">{exp.name}</h1>
        <div className="max-w-[780px] text-muted">
          Choose how much Claude may decide on its own for this experiment, and what it should know.
          Settings stay through Advance a day; Reset restores the defaults.
        </div>
      </header>

      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-[999_1_560px]">
          <SettingsForm
            key={JSON.stringify(initial)}
            experimentId={id}
            primaryMetric={exp.primaryMetric}
            initial={initial}
            flags={flags}
            decisionDays={decisionDays}
            today={world.day}
            locked={world.revealed}
            forcedAskReason={forced ? forced.text : null}
            autoSuggestion={suggestion}
          />
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
          <section aria-labelledby="spec" className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-5">
            <h2 id="spec" className="m-0 text-base font-semibold">
              The test
            </h2>
            <div>
              <span className="text-muted">Hypothesis</span>
              <br />
              {exp.hypothesis}
            </div>
            <div>
              <span className="text-muted">Primary metric</span>
              <br />
              {metricLabel(exp.primaryMetric)}
              {exp.targetRate !== null &&
                (exp.baselineRate === null
                  ? `: reach ${rate(exp.targetRate)}`
                  : `: ${rate(exp.baselineRate)} → ${rate(exp.targetRate)}`)}
            </div>
            <div>
              <span className="text-muted">Started</span>
              <br />
              Day {exp.startDay} · {shortDate(dayToDate(exp.startDay))}
            </div>
          </section>
          <section aria-labelledby="rules" className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-5">
            <h2 id="rules" className="m-0 text-base font-semibold">
              Workspace rules
            </h2>
            <div className="text-[13px] text-muted">
              Every experiment inherits these. It can be stricter, never looser.
              {exp.tags.length > 0 && <> Tags: {exp.tags.join(", ")}.</>}
            </div>
            <ul className="m-0 flex flex-col gap-1.5 pl-5 text-[13px]">
              {rules.map((r) => (
                <li key={r.id}>
                  {r.text}
                  <span className="text-muted"> · {r.kind === "force_ask" ? "forces Ask mode" : "checked on every call"}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-5">
            <div className="font-semibold">Flag (simulated)</div>
            {exp.flag ? (
              <>
                <div className="font-mono text-[13px]">{exp.flag.key}</div>
                <div className="text-[13px] text-muted">
                  Rollout {exp.flag.rolloutPct}% ·{" "}
                  {exp.flag.variants.map((v) => `${v.key} ${v.weight}%`).join(", ")} · last changed by{" "}
                  {exp.flag.updatedBy}
                </div>
              </>
            ) : (
              <div className="text-[13px] text-muted">No flag found.</div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

async function SetupLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Setup id={id} />;
}

export default function SettingsPage(props: PageProps<"/experiments/[id]/settings">) {
  return (
    <main className="px-4 py-6 md:px-8">
      <Suspense fallback={<p className="text-muted">Loading settings…</p>}>
        <SetupLoader params={props.params} />
      </Suspense>
    </main>
  );
}
