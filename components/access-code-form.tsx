"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// Typed access code, for anyone who got the code without the link.
export function AccessCodeForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setMessage(null);
    const res = await fetch("/api/access", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json().catch(() => ({}));
    setPending(false);
    if (res.ok && data.ok) {
      setCode("");
      router.refresh();
    } else {
      setMessage(data.error ?? "That code didn't work.");
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor="access-code" className="text-xs text-muted">
        Access code (from the email)
      </label>
      <div className="flex gap-2">
        <input
          id="access-code"
          type="password"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Access code"
          autoComplete="off"
          className="h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-white px-3"
        />
        <button
          type="submit"
          disabled={pending || !code}
          className="h-10 rounded-lg bg-ink px-3 text-ivory disabled:opacity-50"
        >
          Unlock
        </button>
      </div>
      {message && <p className="text-sm text-clay-ink">{message}</p>}
    </form>
  );
}
