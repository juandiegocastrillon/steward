"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { EVENT_LABELS } from "@/lib/labels";

// The demo controls, styled as a demo control (dashed border, "Simulator" label)
// so nobody mistakes them for product UI. Each action calls /api/sim/* and then
// refreshes the server-rendered page.

const KINDS = Object.entries(EVENT_LABELS);

export function SimulatorBar({
  day,
  dateLabel,
  revealed,
  decisionDay,
  experiments,
}: {
  day: number;
  dateLabel: string;
  revealed: boolean;
  decisionDay: number;
  experiments: { id: string; name: string }[];
}) {
  const router = useRouter();
  const params = useParams<{ id?: string }>();
  const [pending, setPending] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [injectOpen, setInjectOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [agent, setAgent] = useState<"decision" | "monitor">("decision");
  const [confirmReset, setConfirmReset] = useState(false);
  const [kind, setKind] = useState(KINDS[0][0]);
  const [picked, setPicked] = useState<string | null>(null);
  const experimentId = picked ?? params.id ?? experiments[0]?.id ?? "";

  async function call(path: string, body?: unknown) {
    setPending(path);
    setMessage(null);
    const res = await fetch(`/api/sim/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    setPending(null);
    if (!res.ok) setMessage(data.error ?? "Something went wrong.");
    // Skip 90 days reveals the outcomes: show how Claude's calls held up.
    else if (path === "skip90") router.push("/trust");
    router.refresh();
  }

  // Ask Claude now: run a scripted agent, then open the experiment's Decision page,
  // whose agent panel replays the run's steps.
  async function ask() {
    setPending("ask");
    setMessage(null);
    const res = await fetch(`/api/agents/${agent}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ experiment_id: experimentId }),
    });
    const data = await res.json().catch(() => ({}));
    setPending(null);
    setAskOpen(false);
    if (!res.ok) {
      setMessage(data.error ?? "Something went wrong.");
      return;
    }
    const runId = data.runs?.[0]?.runId;
    router.push(`/experiments/${experimentId}${runId ? `?run=${runId}` : ""}`);
    router.refresh();
  }

  const busy = pending !== null;
  const button =
    "h-9 rounded-lg border border-line-strong bg-white px-3 text-[13px] disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="border-b border-line bg-ivory px-4 py-3 md:px-8">
      <div
        role="region"
        aria-label="Simulator"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border-2 border-dashed border-line-strong px-4 py-2.5"
      >
        <div className="flex flex-col">
          <span className="text-[11px] font-semibold tracking-wider text-muted uppercase">Simulator</span>
          <span className="text-[13px]">
            {revealed ? (
              <>
                {dateLabel} · <strong>90-day outcomes revealed</strong>
              </>
            ) : (
              <>
                <strong>Day {day}</strong> of {decisionDay} · {dateLabel}
              </>
            )}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className={button} disabled={busy || revealed} onClick={() => call("advance")}>
            {pending === "advance" ? "Advancing…" : "Advance a day"}
          </button>
          <div className="relative">
            <button
              className={button}
              disabled={busy || revealed}
              aria-expanded={injectOpen}
              onClick={() => {
                setInjectOpen((o) => !o);
                setAskOpen(false);
              }}
            >
              Inject event ▾
            </button>
            {injectOpen && (
              <div className="absolute top-11 left-0 z-20 flex w-80 flex-col gap-3 rounded-xl border border-line bg-white p-4 shadow-lg">
                <label className="flex flex-col gap-1 text-[13px]">
                  <span className="text-muted">Event</span>
                  <select className={button} value={kind} onChange={(e) => setKind(e.target.value)}>
                    {KINDS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[13px]">
                  <span className="text-muted">Experiment</span>
                  <select className={button} value={experimentId} onChange={(e) => setPicked(e.target.value)}>
                    {experiments.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="m-0 text-xs text-muted">In force from today until Reset.</p>
                <button
                  className="h-9 rounded-lg bg-ink px-3 text-[13px] text-ivory disabled:opacity-50"
                  disabled={busy}
                  onClick={async () => {
                    await call("inject", { kind, experiment_id: experimentId });
                    setInjectOpen(false);
                  }}
                >
                  {pending === "inject" ? "Injecting…" : "Inject"}
                </button>
              </div>
            )}
          </div>
          <div className="relative">
            <button
              className={button}
              disabled={busy || revealed}
              aria-expanded={askOpen}
              onClick={() => {
                setAskOpen((o) => !o);
                setInjectOpen(false);
              }}
            >
              Ask Claude now ▾
            </button>
            {askOpen && (
              <div className="absolute top-11 left-0 z-20 flex w-80 flex-col gap-3 rounded-xl border border-line bg-white p-4 shadow-lg">
                <label className="flex flex-col gap-1 text-[13px]">
                  <span className="text-muted">Agent</span>
                  <select className={button} value={agent} onChange={(e) => setAgent(e.target.value as "decision" | "monitor")}>
                    <option value="decision">Decision agent: predict and make the call</option>
                    <option value="monitor">Monitor: check for problems</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[13px]">
                  <span className="text-muted">Experiment</span>
                  <select className={button} value={experimentId} onChange={(e) => setPicked(e.target.value)}>
                    {experiments.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="m-0 text-xs text-muted">Claude&apos;s responses are scripted for this demo.</p>
                <button
                  className="h-9 rounded-lg bg-ink px-3 text-[13px] text-ivory disabled:opacity-50"
                  disabled={busy}
                  onClick={ask}
                >
                  {pending === "ask" ? "Asking…" : "Ask"}
                </button>
              </div>
            )}
          </div>
          <button className={button} disabled={busy || revealed} onClick={() => call("skip90")}>
            {pending === "skip90" ? "Skipping…" : "Skip 90 days"}
          </button>
          {confirmReset ? (
            <span className="flex flex-wrap items-center gap-2 text-[13px]">
              Reset to day 4 and lose your changes?
              <button
                className="h-9 rounded-lg bg-ink px-3 text-[13px] text-ivory disabled:opacity-50"
                disabled={busy}
                onClick={async () => {
                  await call("reset");
                  setConfirmReset(false);
                }}
              >
                {pending === "reset" ? "Resetting…" : "Yes, reset"}
              </button>
              <button className={button} disabled={busy} onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </span>
          ) : (
            <button className={button} disabled={busy} onClick={() => setConfirmReset(true)}>
              Reset
            </button>
          )}
        </div>
        {message && (
          <p role="alert" className="m-0 text-[13px] text-clay-ink">
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
