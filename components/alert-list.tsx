import { metricLabel, SEVERITY_LABELS } from "@/lib/labels";
import type { AlertEvidence } from "@/lib/db/queries";

// Monitor alerts with their evidence, for Home and Decision.
export type AlertItem = { id: number; severity: string; metric: string; summary: string; evidence: AlertEvidence; experimentName?: string };

export function AlertList({ alerts }: { alerts: AlertItem[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {alerts.map((a) => (
        <li key={a.id} className="flex flex-col gap-1 rounded-[10px] bg-white px-3 py-2.5 text-[13px]">
          <div>
            <span className={`font-semibold ${a.severity === "info" ? "text-sky-ink" : "text-clay-ink"}`}>
              {SEVERITY_LABELS[a.severity] ?? a.severity}
            </span>
            <span className="text-muted">
              {" "}
              · {a.experimentName ? `${a.experimentName} · ` : ""}
              {metricLabel(a.metric)}
              {a.evidence.day !== undefined && ` · day ${a.evidence.day}`}
            </span>
          </div>
          <div>{a.summary}</div>
          {a.evidence.lines && a.evidence.lines.length > 0 && (
            <details>
              <summary className="cursor-pointer text-xs text-muted">Evidence</summary>
              <ul className="mt-1 mb-0 flex flex-col gap-0.5 pl-5 text-xs">
                {a.evidence.lines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
