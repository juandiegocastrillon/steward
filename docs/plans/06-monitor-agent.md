# Step 6: Monitor agent

**Time box:** 30 min · **Depends on:** steps 3, 4 and 5 · **Spec:** [Agents](../specs/prototype-technical-spec.md#agents)

## Goal

A cheap Haiku agent reads one or all running experiments through connector-shaped tools and raises alerts. It streams its steps to a side panel. This step also builds the shared tool layer and streaming plumbing that Review reuses.

## Tasks

### Shared tool layer (`lib/agents/tools.ts`)
- [ ] Six read tools, each with a Zod input schema and a handler that calls `lib/db/queries.ts`, scoped to the run's `world_id` and to dates ≤ `sim_date`:
  - `get_experiment_config`
  - `list_experiments`
  - `get_daily_metrics`
  - `get_results_summary` (uses `lib/sim/stats.ts`)
  - `get_segments`
  - `get_tickets`
- [ ] Outputs are shaped like the real connectors (Amplitude Experiment flag, analytics export, Zendesk search) and kept small: summaries, not raw rows, unless a date range is asked for.
- [ ] A bad input is returned as an error tool result, not thrown.
- [ ] No tool may touch `ground_truth`. Add a test that greps the tool layer for it.

### Runner (`lib/agents/runner.ts`)
- [ ] Use the `@anthropic-ai/sdk` tool runner with Zod tools. Check the current helper names in the SDK README before writing; don't guess.
- [ ] Enforce caps in code:
  - Stop after N tool calls (6 for Monitor).
  - Pass `max_tokens` to each call.
  - Stop on the guard's time budget.
- [ ] After every model response, add its `usage` to the run's cost (`lib/agents/cost.ts`). The guard settles the ledger at the end.
- [ ] Mark the system prompt and tool definitions for prompt caching.
- [ ] Save the full transcript (messages, tool calls, results) to `agent_runs.transcript`.

### Streaming
- [ ] The route returns a `text/event-stream`. It emits events for `tool_call`, `tool_result` (short summary), `alert`, `done` (with cost) and `error`.
- [ ] `components/AgentPanel.tsx` reads the stream and shows each step as it happens.

### Monitor itself
- [ ] `lib/agents/monitor.ts`:
  - Model `claude-haiku-5-5`, effort `low`, `max_tokens` 2,000.
  - Read tools plus `raise_alert(experiment_id, severity, metric, summary)`, which inserts into `alerts`.
- [ ] System prompt: check the sample ratio, guardrails (tickets, latency), sudden shifts against the trailing days, and a tracking-bug pattern (zeros, duplicates). Raise only actionable alerts and say why. Raising no alert is a valid result.
- [ ] `POST /api/agents/monitor {experiment_id?}`: guard → run → stream.
- [ ] Wire Advance a day: after generating the day, for Auto-mode experiments, run Monitor (only if the visitor has access and the guard passes; otherwise skip quietly).
- [ ] Show alerts on Home cards and the Review screen, with an acknowledge button.

## Files

`lib/agents/{tools,runner,monitor,prompts}.ts`, `app/api/agents/monitor/route.ts`, `components/AgentPanel.tsx`.

## Done when

- On the fixed seed at day 11, Monitor raises a latency alert on Faster search index. From day 9, it raises a billing-ticket alert on New pricing page.
- With no injected events at day 6 on the checklist experiment, it raises no alert.
- The cost recorded per run is about $0.003, and the ledger shows the settled value.
- The panel streams steps live in production (not buffered until the end).

## Notes

- Set `maxDuration` on the route (120 s per the spec).
- Haiku 5.5 doesn't need adaptive thinking here; keep it cheap.
