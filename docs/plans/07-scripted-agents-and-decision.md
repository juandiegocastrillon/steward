# Step 7: Scripted agents and the Decision screen

**Depends on:** step 6 (merge after it; can be built in parallel against the spec) · **Spec:** [Scripted agents](../specs/prototype-technical-spec.md#scripted-agents), [Screens](../specs/prototype-technical-spec.md#screens-and-routes)

## Goal

Monitor and the decision agent post hand-written responses keyed to the experiment and the simulated day. The Decision screen shows the prediction-first recommendation and its three layers of checks. Ask/Auto acting and workspace rules are enforced in code.

## Tasks

### Scripts (`lib/mock/`)
- [ ] `types.ts`: Zod schemas for a Monitor script entry, a decision script entry and a step list.
- [ ] `monitor.ts`: alerts on the days the scenario plants them:
  - pricing-page billing tickets from day 9;
  - search-index latency on day 11;
  - one template per injectable event kind.
- [ ] `decisions.ts`: for each experiment, an early "extend" entry from day 4 or 5 and a decision-day entry. Each entry has every field below. Write them from the scenario's numbers on the fixed seed; check them against `pnpm sim:check`.
  - `predicted_rate_90d` with its low and high, as a hard number;
  - call and confidence;
  - `checks` in three layers: rules, traps, outside signals;
  - rationale, evidence, risks, `what_would_change_my_mind`;
  - `steps`.
- [ ] Decision-day calls: 5 of 6 match `correct_call`, and the miss has confidence below 0.65. The dark-mode entry on day 5 says extend (peeking). The AI summary button says `launch_to_segment` team_10_plus. Pricing page says kill or `ask` with the billing evidence.
- [ ] A unit test: every script entry parses, and every experiment has an entry for every day from 4 on.

### Runs (`lib/agents/run.ts`, `act.ts`)
- [ ] `runMonitor(world, experimentId?)` and `runDecision(world, experimentId)`: look up the script, insert `agent_runs` (with `steps`) and the `alerts` or `recommendations` row.
- [ ] `act.ts`, in code: Auto mode, no `force_ask` rule matching the tags, within `auto_permissions` and the rollout limit, confidence ≥ threshold, decision not `ask` → apply to the flag (`acted`, `updated_by = "Claude"`). Unit-test that matrix, including that a forced-Ask rule wins.
- [ ] Routes: `POST /api/agents/monitor`, `POST /api/agents/decision` (delete `review`), `PATCH /api/recommendations/[id]`. Agree applies the call to the flag, and Override needs a reason. Both set `responded_at`.
- [ ] Advance a day: run Monitor on every running experiment, and the decision agent on Auto experiments at their decision date.

### Settings and rules
- [ ] Migration: `workspace_rules`, `experiments.who_to_ask` and `tags`. Add to `recommendations`: `sim_day`, `tweak`, `predicted_rate_90d`, `predicted_low`, `predicted_high`, `checks`, `responded_at`. Widen the `decision` values. Add `alerts.evidence`.
- [ ] Seed two rules: "Pricing and billing experiments always use Ask" (`force_ask`, tags `pricing`) and "No dark patterns" (`forbid`, shown as a trap check). Seed `who_to_ask` names and tags.
- [ ] Setup: a "Who to ask" field; the applicable workspace rules; Auto disabled with the reason when a rule forces Ask. The PATCH route enforces the same.

### Screens
- [ ] Rename Review to **Decision** everywhere (page, labels, "Ready for a decision", Simulator "Ask Claude now").
- [ ] Recommendation card, in this order:
  - predicted 90-day rate against baseline and target;
  - the call and confidence;
  - checks in three groups with pass/warn/fail;
  - evidence, risks, what would change my mind;
  - Agree or Override (with a reason). When the call is pending, show "Waiting on {who_to_ask}".
- [ ] Step panel: replays `steps` about 400 ms apart after a run. Past runs are listed and can be expanded.
- [ ] Alerts show their evidence on Home and Decision.

## Done when

- On a fresh world, Advance to day 9 raises the billing alert on New pricing page and to day 11 the latency alert on Faster search index.
- On day 5, Ask Claude now on Dark mode default returns extend.
- On day 14 every experiment has a decision, and the Auto experiments acted only within their permissions.
- Pricing page cannot be set to Auto.
- Tests, lint and build pass.
