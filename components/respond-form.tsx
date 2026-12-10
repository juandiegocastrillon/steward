"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonPrimary, buttonSecondary } from "@/components/ui";

// Agree applies Claude's call to the simulated flag; Override needs a reason.
// Both are recorded in the Audit.
export function RespondForm({
  recommendationId,
  whoToAsk,
  acted,
  locked,
}: {
  recommendationId: number;
  whoToAsk: string;
  acted: boolean;
  locked: boolean;
}) {
  const router = useRouter();
  const [overriding, setOverriding] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(response: "agree" | "override") {
    setPending(true);
    setError(null);
    const res = await fetch(`/api/recommendations/${recommendationId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ response, reason: response === "override" ? reason : undefined }),
    });
    const data = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok) setError(data.error ?? "Something went wrong.");
    else router.refresh();
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="text-[13px] text-muted">
        {acted
          ? "Claude applied this on its own (Auto mode). Agree or override to record the team's view."
          : `Waiting on ${whoToAsk || "the team"}.`}
      </div>
      {overriding ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send("override");
          }}
        >
          <label htmlFor="reason" className="text-[13px] font-medium">
            Why override?
          </label>
          <textarea
            id="reason"
            required
            rows={3}
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="For example: sales promised this to two large customers."
            className="box-border w-full rounded-[10px] border border-line-strong bg-white p-3"
          />
          <div className="flex gap-2">
            <button type="submit" className={buttonPrimary} disabled={pending || !reason.trim()}>
              {pending ? "Saving…" : "Override"}
            </button>
            <button type="button" className={buttonSecondary} disabled={pending} onClick={() => setOverriding(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button className={buttonPrimary} disabled={pending || locked} onClick={() => send("agree")}>
            {pending ? "Saving…" : acted ? "Agree" : "Agree and apply"}
          </button>
          <button className={buttonSecondary} disabled={pending || locked} onClick={() => setOverriding(true)}>
            Override
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="m-0 text-[13px] text-clay-ink">
          {error}
        </p>
      )}
    </div>
  );
}
