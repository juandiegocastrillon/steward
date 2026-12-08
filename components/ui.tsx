import Link from "next/link";
import { statusLabel } from "@/lib/labels";

// Small shared pieces in the design canvas's style. Server-safe (no hooks).

const TONES = {
  clay: "bg-clay-soft text-clay-ink",
  sky: "bg-sky-soft text-sky-ink",
  moss: "bg-moss-soft text-moss-ink",
  iris: "bg-iris-soft text-iris-ink",
  plain: "bg-panel text-muted",
} as const;

export function Badge({ tone = "plain", children }: { tone?: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function ModeBadge({ mode }: { mode: string }) {
  return mode === "auto" ? <Badge tone="moss">Auto</Badge> : <Badge tone="sky">Ask</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const tone = status === "ready_for_review" ? "clay" : status === "running" ? "plain" : "iris";
  return <Badge tone={tone}>{statusLabel(status)}</Badge>;
}

export function Card({
  children,
  className = "",
  ...rest
}: React.HTMLAttributes<HTMLElement> & { children: React.ReactNode }) {
  return (
    <section className={`rounded-2xl border border-line bg-white px-6 py-5 ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function SectionTitle({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="m-0 text-base font-semibold">
      {children}
    </h2>
  );
}

// The simulated flag lives on the Setup page; there is no real Amplitude to link to.
export function FlagLink({ experimentId, flagKey, label = "Flag: " }: { experimentId: string; flagKey: string; label?: string }) {
  return (
    <Link
      href={`/experiments/${experimentId}/settings#flag`}
      className="inline-flex items-center gap-1.5 font-mono text-xs text-muted hover:text-ink"
      aria-label={`Open flag ${flagKey}`}
    >
      {label}
      {flagKey}
      <svg aria-hidden="true" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 2H2v8h8V7" />
        <path d="M7 2h3v3" />
        <path d="M10 2L5.5 6.5" />
      </svg>
    </Link>
  );
}

// An empty slot a later build step fills, drawn so the layout is final now.
export function Slot({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-dashed border-line-strong bg-white/60 px-5 py-4">
      <div className="font-semibold">{title}</div>
      <div className="text-[13px] text-muted">{children}</div>
    </section>
  );
}

export const buttonPrimary =
  "inline-flex h-10 items-center rounded-[10px] bg-ink px-4 text-ivory no-underline disabled:opacity-50";
export const buttonSecondary =
  "inline-flex h-10 items-center rounded-[10px] border border-line-strong bg-white px-4 text-ink no-underline disabled:opacity-50";
