import { eq } from "drizzle-orm";
import { connection } from "next/server";
import { Suspense } from "react";
import { db } from "@/lib/db/client";
import { appSettings } from "@/lib/db/schema";

// Placeholder for step 1: proves the database round trip in production.
// Replaced by the Experiments home in step 4.

async function AgentsEnabled() {
  await connection(); // read on every request, not at build time
  const [row] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, "agents_enabled"));

  return (
    <p className="font-mono text-sm">
      {row
        ? `Database connected: agents_enabled = ${JSON.stringify(row.value)}`
        : "Database connected, but app_settings has no agents_enabled row"}
    </p>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">Claude Steward</h1>
      <p className="text-zinc-600">Prototype under construction.</p>
      <Suspense fallback={<p className="font-mono text-sm">Connecting to the database…</p>}>
        <AgentsEnabled />
      </Suspense>
    </main>
  );
}
