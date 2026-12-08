"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Temporary simulator bar for the step 2 placeholder home, so the simulator can be
// tried before step 4 builds the real Simulator bar.

const KINDS = [
  ["ticket_spike", "Ticket spike"],
  ["latency_regression", "Latency regression"],
  ["segment_traffic_drop", "Traffic drop (1-seat workspaces)"],
  ["tracking_bug", "Tracking bug"],
] as const;

export function SimControls({
  day,
  simDate,
  revealed,
  experiments,
}: {
  day: number;
  simDate: string;
  revealed: boolean;
  experiments: { id: string; name: string; status: string }[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [kind, setKind] = useState<string>(KINDS[0][0]);
  const [experimentId, setExperimentId] = useState(experiments[0]?.id ?? "");

  async function call(path: string, body?: unknown) {
    setPending(true);
    setMessage(null);
    const res = await fetch(`/api/sim/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok) setMessage(data.error ?? "Something went wrong.");
    router.refresh();
  }

  const button = "rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50";

  return (
    <section className="flex flex-col gap-3 rounded-lg border-2 border-dashed border-zinc-400 p-4">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Simulator</span>
        <span className="text-sm">
          Day {day} · {simDate}
          {revealed && " · 90-day outcomes revealed"}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={pending || revealed} onClick={() => call("advance")}>
          Advance a day
        </button>
        <button className={button} disabled={pending || revealed} onClick={() => call("skip90")}>
          Skip 90 days
        </button>
        <button
          className={button}
          disabled={pending}
          onClick={() => confirm("Reset this world to day 4?") && call("reset")}
        >
          Reset
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <select className={button} value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select className={button} value={experimentId} onChange={(e) => setExperimentId(e.target.value)}>
          {experiments.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <button
          className={button}
          disabled={pending || revealed}
          onClick={() => call("inject", { kind, experiment_id: experimentId })}
        >
          Inject event
        </button>
      </div>
      <ul className="text-sm text-zinc-600">
        {experiments.map((e) => (
          <li key={e.id}>
            {e.name}: {e.status.replaceAll("_", " ")}
          </li>
        ))}
      </ul>
      {message && <p className="text-sm text-red-600">{message}</p>}
    </section>
  );
}
