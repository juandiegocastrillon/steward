"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  DECISION_DAY_MAX,
  DECISION_DAY_MIN,
  GUARDRAILS,
  LAUNCH_PCTS,
  type Settings,
} from "@/lib/experiments";
import { metricLabel } from "@/lib/labels";

// The Setup screen's form. Saves the whole form with PATCH /api/experiments/[id].

const field =
  "h-11 box-border rounded-[10px] border border-line-strong bg-white px-3 text-ink disabled:opacity-60";
const THRESHOLDS = [0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95];
// 0.315 → "31.5"; the rate fields are typed as percentages.
const asPercent = (x: number | null) => (x === null ? "" : String(Math.round(x * 10000) / 100));

export function SettingsForm({
  experimentId,
  primaryMetric,
  initial,
  flags,
  decisionDays,
  today,
  locked,
  forcedAskReason,
  autoSuggestion,
}: {
  experimentId: string;
  primaryMetric: string;
  initial: Settings;
  flags: { key: string; rolloutPct: number }[];
  decisionDays: { day: number; label: string }[];
  today: number;
  locked: boolean;
  forcedAskReason: string | null;
  autoSuggestion: { right: number; of: number } | null;
}) {
  const router = useRouter();
  const [s, setS] = useState<Settings>(initial);
  const [baselineText, setBaselineText] = useState(asPercent(initial.baseline_rate));
  const [targetText, setTargetText] = useState(asPercent(initial.target_rate || null));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const ask = s.mode === "ask";
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setS((prev) => ({ ...prev, [k]: v }));
    setMessage(null);
  };
  const perm = <K extends keyof Settings["auto_permissions"]>(k: K, v: Settings["auto_permissions"][K]) =>
    set("auto_permissions", { ...s.auto_permissions, [k]: v });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setMessage(null);
    const res = await fetch(`/api/experiments/${experimentId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(s),
    });
    const data = await res.json().catch(() => ({}));
    setPending(false);
    if (res.ok) {
      setMessage({ ok: true, text: "Saved." });
      router.refresh();
    } else {
      setMessage({ ok: false, text: data.error ?? "Couldn't save." });
    }
  }

  const modeCard = (mode: "ask" | "auto", title: string, text: string) => {
    const on = s.mode === mode;
    const blocked = mode === "auto" && forcedAskReason !== null;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        disabled={locked || blocked}
        onClick={() => set("mode", mode)}
        className={`flex flex-col gap-1.5 rounded-xl p-4 text-left disabled:cursor-not-allowed ${on ? "border-2 border-ink bg-white" : "border border-line-strong bg-ivory"} ${blocked ? "opacity-60" : ""}`}
      >
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="text-muted">{text}</span>
        {blocked && <span className="text-[13px] font-medium text-clay-ink">Not allowed. Workspace rule: {forcedAskReason}.</span>}
      </button>
    );
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      <section aria-labelledby="mode" className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white px-6 py-5">
        <h2 id="mode" className="m-0 text-base font-semibold">
          Claude&apos;s mode for this experiment
        </h2>
        {autoSuggestion && (
          <div className="rounded-xl bg-moss-soft px-4 py-3 text-[13px] text-moss-ink">
            <span className="font-semibold">Claude suggests Auto:</span> right on {autoSuggestion.right} of{" "}
            {autoSuggestion.of} similar past experiments (by tag, from the backtest on Trust analytics).
          </div>
        )}
        <div role="radiogroup" aria-label="Mode" className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
          {modeCard("ask", "Ask", "Claude recommends at the decision point, and you agree or override. Both calls go to the Audit.")}
          {modeCard("auto", "Auto", "Claude launches, stops or extends on its own within the limits below, and asks you when anything falls outside them.")}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="font-medium">Who to ask</span>
          <input
            type="text"
            className={field}
            disabled={locked}
            maxLength={200}
            value={s.who_to_ask}
            placeholder="For example: Maya Chen (Activation PM)"
            onChange={(e) => set("who_to_ask", e.target.value)}
          />
          <span className="text-xs text-muted">When Claude won&apos;t act on its own, it waits for this person.</span>
        </label>
      </section>

      <section aria-labelledby="cfg" className="flex flex-col gap-6 rounded-2xl border border-line bg-white px-6 py-5">
        <h2 id="cfg" className="m-0 text-base font-semibold">
          Settings
        </h2>

        <fieldset disabled={locked} className={`m-0 flex flex-col gap-2.5 border-0 p-0 ${ask ? "opacity-60" : ""}`}>
          <legend className="mb-2.5 p-0 font-medium">
            What Claude may do on its own{" "}
            <span className="font-normal text-muted">
              · {ask ? "used only in Auto mode" : "anything else, Claude asks first"}
            </span>
          </legend>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {(
              [
                ["may_extend", "Extend the test"],
                ["may_stop", "Stop it and roll back"],
                ["may_launch", "Launch it"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={s.auto_permissions[k]}
                  onChange={(e) => perm(k, e.target.checked)}
                  className="h-[18px] w-[18px] accent-ink"
                />
                {label}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5">
            <label className="flex flex-col gap-1.5">
              <span>Launch to at most</span>
              <select
                className={field}
                value={s.auto_permissions.max_launch_pct}
                onChange={(e) => perm("max_launch_pct", Number(e.target.value) as (typeof LAUNCH_PCTS)[number])}
              >
                {LAUNCH_PCTS.map((p) => (
                  <option key={p} value={p}>
                    {p}% of users
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span>Ask me when confidence is below</span>
              <select
                className={field}
                value={s.auto_confidence_threshold}
                onChange={(e) => set("auto_confidence_threshold", Number(e.target.value))}
              >
                {THRESHOLDS.map((t) => (
                  <option key={t} value={t}>
                    {Math.round(t * 100)}%
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>

        <fieldset disabled={locked} className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 font-medium">Guardrails</legend>
          <div className="text-[13px] text-muted">Metrics Claude checks before the primary metric.</div>
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            {GUARDRAILS.map((g) => (
              <label key={g} className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={s.guardrails.includes(g)}
                  onChange={(e) =>
                    set(
                      "guardrails",
                      e.target.checked
                        ? GUARDRAILS.filter((x) => x === g || s.guardrails.includes(x))
                        : s.guardrails.filter((x) => x !== g),
                    )
                  }
                  className="h-[18px] w-[18px] accent-ink"
                />
                {metricLabel(g)}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={locked} className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 p-0 font-medium">Goal for {metricLabel(primaryMetric)}</legend>
          <div className="text-[13px] text-muted">
            The hypothesis as hard numbers: where the rate stood before the test, and where it should
            get. Leave the baseline empty for a new metric with no history.
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5">
            <label className="flex flex-col gap-1.5">
              <span>Baseline rate (%)</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={0.1}
                className={field}
                value={baselineText}
                placeholder="No baseline yet"
                onChange={(e) => {
                  setBaselineText(e.target.value);
                  set("baseline_rate", e.target.value === "" ? null : Number(e.target.value) / 100);
                }}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span>Target rate (%)</span>
              <input
                type="number"
                inputMode="decimal"
                min={0.1}
                max={100}
                step={0.1}
                required
                className={field}
                value={targetText}
                onChange={(e) => {
                  setTargetText(e.target.value);
                  set("target_rate", Number(e.target.value) / 100);
                }}
              />
            </label>
          </div>
        </fieldset>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5">
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">Decision date</span>
            <select
              className={field}
              disabled={locked}
              value={s.decision_day}
              onChange={(e) => set("decision_day", Number(e.target.value))}
            >
              {decisionDays.map((d) => (
                <option key={d.day} value={d.day}>
                  {d.label}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted">
              Day {DECISION_DAY_MIN} to {DECISION_DAY_MAX}. Today is day {today}; a date already passed
              makes it ready for a decision now.
            </span>
          </label>
          <label id="flag" className="flex flex-col gap-1.5">
            <span className="font-medium">Feature flag</span>
            <select
              className={`${field} font-mono text-[13px]`}
              disabled={locked}
              value={s.flag_key}
              onChange={(e) => set("flag_key", e.target.value)}
            >
              {flags.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.key}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted">Claude changes traffic only through this flag.</span>
          </label>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="ctx" className="font-medium">
            Context for Claude
          </label>
          <div className="text-[13px] text-muted">
            Anything Claude should keep in mind for this experiment. It rereads this before every check
            and decision.
          </div>
          <textarea
            id="ctx"
            rows={6}
            disabled={locked}
            value={s.context_for_claude}
            onChange={(e) => set("context_for_claude", e.target.value)}
            placeholder="For example: a sales webinar on day 10 will bring a spike of large-workspace trials."
            maxLength={4000}
            className="box-border w-full resize-y rounded-[10px] border border-line-strong bg-white p-3 leading-normal"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-4">
          <button
            type="submit"
            disabled={pending || locked}
            className="h-11 rounded-xl bg-ink px-5 font-medium text-ivory disabled:opacity-50"
          >
            {pending ? "Saving…" : `Save in ${ask ? "Ask" : "Auto"} mode`}
          </button>
          {locked && <span className="text-[13px] text-muted">The 90 days have passed. Reset to change settings.</span>}
          {message && (
            <span role="status" className={`text-[13px] ${message.ok ? "text-moss-ink" : "text-clay-ink"}`}>
              {message.text}
            </span>
          )}
        </div>
      </section>
    </form>
  );
}
