"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { buttonSecondary } from "@/components/ui";

// The step panel: Ask Claude now on this experiment, then replay the run's scripted
// steps about 400 ms apart so it reads like an agent working. Past runs are listed
// below and expand to their steps. A `?run=<id>` in the URL (from the Simulator
// bar) replays that run on arrival.

export type PanelRun = { id: string; agent: string; simDay: number; steps: string[] };

const STEP_MS = 400;
const agentName = (a: string) => (a === "monitor" ? "Monitor" : "Decision agent");

// One run's steps, revealed STEP_MS apart. Keyed by run id, so a new run starts over.
function Replay({ run }: { run: PanelRun }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= run.steps.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [run, shown]);
  return (
    <div aria-live="polite" className="rounded-xl bg-panel px-4 py-3">
      <div className="mb-1.5 text-[13px] font-medium">{agentName(run.agent)}</div>
      <ol className="m-0 flex flex-col gap-1 pl-5 font-mono text-[12px]">
        {run.steps.slice(0, shown).map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {shown < run.steps.length && <div className="mt-1 text-xs text-muted">Working…</div>}
    </div>
  );
}

export function AgentPanel({ experimentId, runs, locked }: { experimentId: string; runs: PanelRun[]; locked: boolean }) {
  const router = useRouter();
  const search = useSearchParams();
  const [asked, setAsked] = useState<PanelRun | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fromUrl = search.get("run");
  const replay = asked ?? runs.find((r) => r.id === fromUrl) ?? null;

  async function ask(agent: "monitor" | "decision") {
    setPending(agent);
    setError(null);
    const res = await fetch(`/api/agents/${agent}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ experiment_id: experimentId }),
    });
    const data = await res.json().catch(() => ({}));
    setPending(null);
    if (!res.ok) {
      setError(data.error ?? "Something went wrong.");
      return;
    }
    const run = data.runs?.[0];
    if (run) setAsked({ id: run.runId, agent: run.agent, simDay: -1, steps: run.steps });
    router.refresh();
  }

  const past = runs.filter((r) => r.id !== replay?.id);

  return (
    <section aria-labelledby="agent-panel" className="flex flex-col gap-3 rounded-2xl border border-line bg-white px-5 py-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="agent-panel" className="m-0 text-base font-semibold">
          Agent runs
        </h2>
        <span className="text-xs text-muted">Scripted</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={buttonSecondary} disabled={pending !== null || locked} onClick={() => ask("decision")}>
          {pending === "decision" ? "Asking…" : "Ask for a decision"}
        </button>
        <button className={buttonSecondary} disabled={pending !== null || locked} onClick={() => ask("monitor")}>
          {pending === "monitor" ? "Checking…" : "Run Monitor"}
        </button>
      </div>
      {error && (
        <p role="alert" className="m-0 text-[13px] text-clay-ink">
          {error}
        </p>
      )}

      {replay && <Replay key={replay.id} run={replay} />}

      {past.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {past.map((r) => (
            <li key={r.id}>
              <details className="rounded-lg border border-line-soft px-3 py-2 text-[13px]">
                <summary className="cursor-pointer">
                  {agentName(r.agent)} · day {r.simDay}
                  <span className="text-muted"> · {r.steps.at(-1)}</span>
                </summary>
                <ol className="mt-2 mb-0 flex flex-col gap-1 pl-5 font-mono text-[12px]">
                  {r.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </details>
            </li>
          ))}
        </ul>
      )}
      {runs.length === 0 && !replay && <p className="m-0 text-[13px] text-muted">No runs yet.</p>}
    </section>
  );
}
