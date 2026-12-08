import { asc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { Sidebar, SidebarFrame } from "@/components/sidebar";
import { SimulatorBar } from "@/components/simulator-bar";
import { db } from "@/lib/db/client";
import { experiments } from "@/lib/db/schema";
import { longDate } from "@/lib/labels";
import { currentWorld } from "@/lib/session";

// The signed-in app: sidebar, Simulator bar across the top, then the page.

async function Bar() {
  const { world, worldId } = await currentWorld();
  const list = await db
    .select({ id: experiments.id, name: experiments.name })
    .from(experiments)
    .where(eq(experiments.worldId, worldId))
    .orderBy(asc(experiments.name));
  return (
    <SimulatorBar
      day={world.day}
      dateLabel={longDate(world.simDate)}
      revealed={world.revealed}
      decisionDay={world.lastDecisionDay}
      experiments={list}
    />
  );
}

function BarFallback() {
  return (
    <div className="border-b border-line px-4 py-3 md:px-8">
      <div className="h-[58px] rounded-xl border-2 border-dashed border-line-strong" />
    </div>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Suspense fallback={<SidebarFrame />}>
        <Sidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<BarFallback />}>
          <Bar />
        </Suspense>
        {children}
      </div>
    </div>
  );
}
