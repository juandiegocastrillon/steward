import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AccessCodeForm } from "@/components/access-code-form";
import { SignOutButton } from "@/components/sign-in-button";
import { SimControls } from "@/components/sim-controls";
import { db } from "@/lib/db/client";
import { experiments } from "@/lib/db/schema";
import { getWorldState } from "@/lib/sim/world";
import { getVisitor } from "@/lib/visitor";

// Placeholder home for steps 2 and 3: shows who you are, whether agent runs are
// unlocked, and a temporary simulator bar. Replaced by the Experiments home in step 4.

async function VisitorStatus() {
  await connection(); // read on every request, not at build time
  const visitor = await getVisitor();
  if (!visitor) redirect("/auth/sign-in");
  const world = await getWorldState(visitor.id); // seeds the world on first visit
  const list = await db
    .select({ id: experiments.id, name: experiments.name, status: experiments.status })
    .from(experiments)
    .where(eq(experiments.worldId, visitor.id))
    .orderBy(asc(experiments.name));

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <p>Signed in as {visitor.name}.</p>
        <SignOutButton />
      </div>
      {visitor.hasAccess ? (
        <p className="text-green-700">Agent runs are unlocked.</p>
      ) : (
        <>
          <p className="text-zinc-600">
            Agent runs are locked. Open the link from the email, or enter the access code.
          </p>
          <AccessCodeForm />
        </>
      )}
      <SimControls
        day={world.day}
        simDate={world.simDate}
        revealed={world.revealed}
        experiments={list}
      />
    </section>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">Claude Steward</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <VisitorStatus />
      </Suspense>
    </main>
  );
}
