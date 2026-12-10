# Step 8: Audit, Trust analytics and backtest

> Step 9 replaced the calibration chart and the p<0.05 comparisons with a plain track record; see [09-trust-track-record.md](09-trust-track-record.md).

**Depends on:** step 7's schema (merge after it; can be built in parallel against the spec, using seeded test rows) · **Spec:** [Screens](../specs/prototype-technical-spec.md#screens-and-routes), [Scripted agents](../specs/prototype-technical-spec.md#scripted-agents)

## Goal

After Skip 90 days, a reviewer sees whether Claude's predictions and calls held up at 30 and 90 days, how often the team agreed and overrode it, how calibrated it was, and how it compares with "ship if p<0.05" both on the live experiments and on a backtest of past ones. This is the proposal's success metrics made visible.

## Tasks

### Scoring
- [ ] Scenario and migration: give `ground_truth` an `outcome_30d`, and give `outcome_90d` the measured primary rate per arm. Add `recommendations.measured_rate_30d`, `measured_rate_90d` and `score`. Coordinate column names with step 7 through the spec.
- [ ] Skip 90 days fills the measured rates for what was actually launched, scores each call against `correct_call`, and records whether the measured 90-day rate fell inside the predicted interval.

### Backtest data (`lib/mock/backtest.ts`)
- [ ] About 24 past Fieldnote experiments. Each has tags, the team's call and confidence, the p<0.05 call, Claude's predicted rate and interval, its call and confidence, the measured 90-day rate, and `reversed` (launched, then rolled back).
- [ ] Shape it so Claude:
  - predicts at least as accurately as the team, and is better calibrated;
  - catches more reversals than p<0.05 at a similar false-alarm rate;
  - still misses some.
- [ ] Compute the base rate of reversals.
- [ ] A unit test pins these headline numbers.

### Trust analytics (`/trust`)
- [ ] **Audit table**, one row per recommendation:
  - experiment, day, predicted 90-day rate and interval, call, confidence;
  - acted, the PM's response and override reason;
  - measured at 30 and 90 days, and the score;
  - its steps, expandable.
- [ ] Headline tiles:
  - track record, the share of scored calls that were correct;
  - team agreement, the share of Agree among answered calls;
  - override rate, with the proposal's 30% kill line.
- [ ] Calibration chart (Recharts): confidence buckets against the share correct, with the diagonal. It uses the backtest and live calls together, with a caption on the small sample.
- [ ] Live comparison: Claude against p<0.05 on decision day for the 6 experiments.
- [ ] **Backtest panel**: prediction accuracy and calibration for Claude and the team; reversals caught and false alarms for Claude and p<0.05; the base rate.
- [ ] Caption: killed experiments are measured from the simulation's truth, where a real product would use a holdback.
- [ ] Nav: Trust analytics link enabled. Skip 90 days opens `/trust`.

### Auto suggestion
- [ ] `lib/trust.ts`: `autoSuggestion(tags)` is true when the backtest calls with matching tags are at least 80% correct across at least 5 experiments. Setup shows "Claude suggests Auto: right on 9 of 10 similar past experiments", but never for an experiment that a rule forces to Ask.

## Done when

- A full tour on the production URL works: fresh world → day 14 → decisions → Agree on some, Override one → Skip 90 days → Trust analytics shows scores, override rate, calibration and the backtest.
- Tests, lint and build pass.
