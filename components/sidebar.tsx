import { AccessCodeForm } from "@/components/access-code-form";
import { NavLinks } from "@/components/nav-links";
import { SignOutButton } from "@/components/sign-in-button";
import { VISITOR_DAILY_BUDGET_USD as DAILY_BUDGET } from "@/lib/agents/config";
import { visitorSpentToday } from "@/lib/agents/guard";
import { currentWorld } from "@/lib/session";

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
        Claude Steward
      </div>
      <NavLinks />
      {children}
    </nav>
  );
}

export async function Sidebar() {
  const { visitor } = await currentWorld();
  // Settled costs plus any run in progress at its reserved worst case.
  const spent = await visitorSpentToday(visitor.id);
  const money = (n: number) => `$${n.toFixed(2)}`;
  return (
    <SidebarFrame>
      <div className="flex flex-col gap-2 rounded-xl bg-white/70 p-3">
        <div className="text-xs text-muted">Agent budget today</div>
        <div>
          You&apos;ve used <strong>{money(spent)}</strong> of {money(DAILY_BUDGET)}
        </div>
        <div role="img" aria-label={`${money(spent)} of ${money(DAILY_BUDGET)} used`} className="h-1.5 rounded-full bg-line">
          <div className="h-1.5 rounded-full bg-clay" style={{ width: `${Math.min(100, (spent / DAILY_BUDGET) * 100)}%` }} />
        </div>
        {visitor.hasAccess ? (
          <div className="text-[13px] text-moss-ink">Agent runs unlocked</div>
        ) : (
          <AccessCodeForm />
        )}
      </div>

      <div className="flex flex-col gap-2 md:mt-auto">
        <div className="text-xs text-muted">Connected sources (simulated)</div>
        {["Analytics", "Feature flags", "Support tickets"].map((s) => (
          <div key={s} className="flex justify-between">
            <span>{s}</span>
            <span className="text-moss-ink">Connected</span>
          </div>
        ))}
      </div>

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
          <p>The Simulator buttons are free. Only Run agent now calls Claude and costs money.</p>
        </div>
      </details>

      <div className="flex items-center justify-between gap-2 text-[13px] text-muted">
        <span className="truncate">{visitor.name}</span>
        <SignOutButton />
      </div>
    </SidebarFrame>
  );
}
