# Step 8: Trust analytics and docs

**Time box:** 30 min · **Depends on:** step 7 · **Spec:** [Screens](../specs/prototype-technical-spec.md#screens-and-api-routes), [Build plan, deploy and risks](../specs/prototype-technical-spec.md#build-plan-deploy-and-risks)

## Goal

After Skip 90 days, a reviewer can see whether Claude's calls were right, how well-calibrated its confidence was, and how it compares with the naive "ship if p<0.05" rule. The repo has run docs and an eval script.

## Tasks

### Trust analytics (`/trust`)
- [ ] **Audit table**: each recommendation with experiment, day, decision, confidence, acted (yes or no), the PM's response and reason, and score (correct, wrong, or pending until Skip 90 days). Each row links to its transcript.
- [ ] **Track record**: the share of scored calls that were correct.
- [ ] **Team agreement**: the share of Agree among responded calls.
- [ ] **Calibration chart** (Recharts): confidence buckets (0.5–0.6 … 0.9–1.0) against the share correct, with the diagonal for reference. With only 6 experiments it will be sparse; say so in a caption.
- [ ] **Baseline comparison**: on the same world, what "ship if p<0.05 on decision day" would have done for each experiment, scored against `correct_call`, side by side with Claude.
- [ ] Skip 90 days opens `/trust` when it finishes.

### No-code demo
- [ ] A read-only Audit and transcripts from recorded runs (seeded from JSON in `lib/demo/`), shown to visitors without the access code, so the product makes sense without spend.

### Eval script (`scripts/eval.ts`)
- [ ] For each experiment on the fixed seed, and optionally for K extra seeds: advance a fresh world to the decision day, run Review, compare against `correct_call`, and do the same for the p<0.05 baseline.
- [ ] Print accuracy for Claude and the baseline, a per-trap table, and the total cost.
- [ ] Require the `--yes` flag, and print the estimated cost first, because it spends real money.

### README
- [ ] What this is (one paragraph, linking `docs/intent` and `docs/specs`).
- [ ] Live link, and how to get access: the link with the code from the email.
- [ ] **Suggested 5-minute tour** that walks through each trap: which experiment, which day, what to click.
- [ ] Local run: clone, `cp .env.example .env.local`, fill in the variables, `pnpm install`, `pnpm db:migrate && pnpm db:seed`, `pnpm dev`.
- [ ] Cost-control summary (the guard order and the limits) and how to use the kill switch.
- [ ] Known limits: simulated data, planted traps, no real connectors, Planner stubbed.

## Files

`app/trust/page.tsx`, `components/{AuditTable,CalibrationChart}.tsx`, `lib/sim/baseline.ts`, `lib/demo/*.json`, `scripts/eval.ts`, `README.md`.

## Done when

- A full tour runs from a fresh world on the production URL: advance to day 14, Review each experiment, Skip 90 days, Trust analytics shows scores.
- `pnpm eval --yes` prints Claude against the baseline, with Claude ahead on the trap experiments.
- A reviewer can follow the README from a clean clone.

## Notes

- Run the eval before submitting (see Risks in the spec), and keep its output in `docs/plans/eval-results.md` for the write-up.
