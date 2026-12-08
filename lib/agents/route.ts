// Route-level wrapper for the agent routes: sign-in and the access cookie, then
// the guarded run, with guard failures turned into JSON errors.

import { getVisitor, type Visitor } from "@/lib/visitor";
import type { AgentName } from "./config";
import type { RunMeter } from "./cost";
import { GuardError, runGuarded } from "./guard";
import type { GuardFailure } from "./limits";

const fail = (f: GuardFailure) => Response.json({ error: f.error }, { status: f.status });

export async function requireAccess(): Promise<
  { ok: true; visitor: Visitor } | { ok: false; response: Response }
> {
  const visitor = await getVisitor();
  if (!visitor) return { ok: false, response: fail({ status: 401, error: "Sign in with GitHub" }) };
  if (!visitor.hasAccess) {
    return { ok: false, response: fail({ status: 403, error: "Agent runs need the access code" }) };
  }
  return { ok: true, visitor };
}

// Checks access, then runs `fn` under the guard (see runGuarded in ./guard).
export async function guardedRoute(
  agent: AgentName,
  experimentId: string | null,
  fn: (meter: RunMeter, runId: string) => Promise<Response>,
): Promise<Response> {
  const access = await requireAccess();
  if (!access.ok) return access.response;
  try {
    return await runGuarded(access.visitor.id, agent, experimentId, fn);
  } catch (e) {
    if (e instanceof GuardError) return fail({ status: e.status, error: e.message });
    throw e;
  }
}

