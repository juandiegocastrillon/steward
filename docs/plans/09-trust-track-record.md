# Step 9: Trust as a track record

**Depends on:** step 8 · **Spec:** [Screens](../specs/prototype-technical-spec.md#screens-and-routes)

## Goal

Trust analytics answers the question a PM brings to it: "can I let Claude act on its own here?" Step 8 built it to prove the proposal's success metrics to a reviewer, with a calibration chart and a comparison against "ship if p<0.05". Neither helps a PM decide, so both go, and the page becomes a plain track record.

## Tasks

- [x] Remove the calibration chart (`components/trust-charts.tsx`), the calibration and Brier helpers, and the live and backtest comparisons with p<0.05, including the p<0.05 call in `lib/mock/backtest.ts`.
- [x] Headline tiles: live calls that held up at 90 days, past calls that held up (with the team's own record), Claude right when it and the team disagreed, and the override rate against the 30% kill line, with who was right on the overrides once revealed.
- [x] **By kind of experiment**: one row per tag across past and live experiments, with Claude's and the team's past record, Claude's live record, the live experiments and their mode, and a suggestion: Ready for Auto, Keep Ask, Ask because of a workspace rule, or too few to tell. It uses the same rule as the Setup suggestion (at least 80% right on at least 5 past experiments).
- [x] **What Claude caught and missed**: past and live calls in ship / don't-ship terms, as bad ideas stopped, bad ideas shipped and good ideas held back.
- [x] Keep the Audit table and the past-experiments table, without the p<0.05 column.
- [x] `lib/trust.test.ts` pins the new numbers.

## Done when

- After Skip 90 days, Trust analytics shows the live record, the record by kind with a suggestion for each, and the caught and missed lists, with no calibration chart and no p<0.05 comparison.
- Tests, lint and build pass.
