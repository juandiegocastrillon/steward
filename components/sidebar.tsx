import { Suspense } from "react";
import { NavLinks, NavList } from "@/components/nav-links";

export function SidebarFrame({ children }: { children?: React.ReactNode }) {
  return (
    <nav
      aria-label="Workspace"
      className="flex w-full shrink-0 flex-col gap-5 border-b border-line bg-panel px-4 py-5 md:min-h-screen md:w-64 md:border-r md:border-b-0"
    >
      <div className="flex items-center gap-2 font-serif text-xl font-semibold">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#D97757" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />
        </svg>
        Claude Product Experiment
      </div>
      <Suspense fallback={<NavList />}>
        <NavLinks />
      </Suspense>
      {children}
    </nav>
  );
}

export function Sidebar() {
  return (
    <SidebarFrame>
      <div className="flex flex-col gap-2 md:mt-auto">
        <div className="text-xs text-muted">Connected sources (simulated)</div>
        {["Analytics", "Feature flags", "Support tickets"].map((s) => (
          <div key={s} className="flex justify-between">
            <span>{s}</span>
            <span className="text-moss-ink">Connected</span>
          </div>
        ))}
      </div>

      <p className="m-0 text-[13px] text-muted">Claude&apos;s responses are scripted for this demo.</p>

      <details className="rounded-xl border border-line bg-white/70 p-3 text-[13px]">
        <summary className="cursor-pointer font-medium">About this demo</summary>
        <div className="mt-2 flex flex-col gap-2 text-muted">
          <p>
            Fieldnote is a made-up note-taking company. Its users, metrics, tickets and flags are
            simulated in one database, and each experiment has a hidden true effect.
          </p>
          <p>
            The traps are planted on purpose: a novelty effect, a segment split, a ticket spike, a
            latency jump and a lucky early streak. Claude&apos;s calls are scored against the truth
            after Skip 90 days.
          </p>
          <p>
            Claude&apos;s responses are scripted for this demo: Monitor alerts and decisions are
            hand-written for each experiment and day, so no model is called. The demo shows the
            product&apos;s shape, not live model quality.
          </p>
        </div>
      </details>
    </SidebarFrame>
  );
}
