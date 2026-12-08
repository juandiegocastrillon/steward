"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonSecondary } from "@/components/ui";

// Admin-only kill switch for every agent run. Shown on Home only to admin browsers.
export function KillSwitch({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function flip() {
    setPending(true);
    setMessage(null);
    const res = await fetch("/api/admin/agents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: !enabled }),
    });
    const data = await res.json().catch(() => ({}));
    setPending(false);
    if (res.ok) router.refresh();
    else setMessage(data.error ?? "Couldn't change it.");
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-3 text-[13px]">
      <span className="text-xs tracking-wider text-muted uppercase">Admin</span>
      <span>
        Agent runs are <strong>{enabled ? "on" : "paused"}</strong> for everyone.
      </span>
      <button type="button" onClick={flip} disabled={pending} className={`${buttonSecondary} !h-8 !px-3`}>
        {enabled ? "Pause agents" : "Resume agents"}
      </button>
      {message && <span className="text-clay-ink">{message}</span>}
    </div>
  );
}
