import { sql } from "drizzle-orm";
import { db } from "./db/client";

export const IDLE_DAYS = 14;

// Deletes visitors not seen for IDLE_DAYS (their world, agent runs and request log
// go by cascade) and simulator request logs older than a day. A returning browser
// keeps its cookie, so it gets a fresh visitor row and world on its next visit.
export async function deleteIdleVisitors(idleDays = IDLE_DAYS): Promise<{ visitors: number; requestLog: number }> {
  const gone = await db.execute(
    sql`delete from visitors where last_seen < now() - make_interval(days => ${idleDays})`,
  );
  const log = await db.execute(sql`delete from request_log where created_at < now() - interval '1 day'`);
  return { visitors: gone.rowCount ?? 0, requestLog: log.rowCount ?? 0 };
}
