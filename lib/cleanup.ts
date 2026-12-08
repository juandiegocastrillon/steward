import { sql } from "drizzle-orm";
import { db } from "./db/client";

export const IDLE_DAYS = 14;

// Deletes the worlds of visitors not seen for IDLE_DAYS (their world rows cascade)
// and simulator request logs older than a day. `agent_runs` and `spend_ledger`
// are kept for cost history; a returning visitor gets a fresh world on next visit.
// `onlyVisitorId` limits it to one visitor, for the guard check script.
export async function deleteIdleWorlds(
  idleDays = IDLE_DAYS,
  onlyVisitorId?: string,
): Promise<{ worlds: number; requestLog: number }> {
  const scope = onlyVisitorId ? sql`and v.id = ${onlyVisitorId}` : sql``;
  const worlds = await db.execute(sql`
    delete from worlds w using visitors v
    where v.id = w.id and v.last_seen < now() - make_interval(days => ${idleDays}) ${scope}
  `);
  const log = await db.execute(sql`delete from request_log where created_at < now() - interval '1 day'`);
  return { worlds: worlds.rowCount ?? 0, requestLog: log.rowCount ?? 0 };
}
