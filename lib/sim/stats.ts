// The statistics the screens and agents read, computed in code so the agent never
// does arithmetic.

export type Counts = { users: number; conversions: number };

export type TestResult = {
  control: Counts & { rate: number };
  treatment: Counts & { rate: number };
  lift: number; // relative: treatment rate / control rate − 1
  ciLow: number; // 95% CI on the relative lift
  ciHigh: number;
  pValue: number; // two-sided, pooled two-proportion z-test
};

// Standard normal CDF (Abramowitz and Stegun 7.1.26 via erf; error < 1.5e-7).
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

export function twoProportionTest(control: Counts, treatment: Counts): TestResult {
  const pc = control.users ? control.conversions / control.users : 0;
  const pt = treatment.users ? treatment.conversions / treatment.users : 0;
  const pooled =
    (control.conversions + treatment.conversions) / Math.max(1, control.users + treatment.users);
  const sePooled = Math.sqrt(pooled * (1 - pooled) * (1 / control.users + 1 / treatment.users));
  const z = sePooled > 0 ? (pt - pc) / sePooled : 0;
  const pValue = 2 * (1 - normalCdf(Math.abs(z)));

  // CI on the absolute difference (unpooled), scaled by the control rate.
  const se = Math.sqrt((pc * (1 - pc)) / control.users + (pt * (1 - pt)) / treatment.users);
  const diff = pt - pc;
  const scale = pc > 0 ? 1 / pc : 0;

  return {
    control: { ...control, rate: pc },
    treatment: { ...treatment, rate: pt },
    lift: pc > 0 ? pt / pc - 1 : 0,
    ciLow: (diff - 1.96 * se) * scale,
    ciHigh: (diff + 1.96 * se) * scale,
    pValue,
  };
}

// Sample-ratio check: chi-square (1 df) on users against the expected split.
// A mismatch (p < 0.001) means assignment or logging is broken, so the results can't be trusted.
export function sampleRatioCheck(
  controlUsers: number,
  treatmentUsers: number,
  treatmentShare = 0.5,
): { pValue: number; mismatch: boolean } {
  const total = controlUsers + treatmentUsers;
  if (total === 0) return { pValue: 1, mismatch: false };
  const expT = total * treatmentShare;
  const expC = total - expT;
  const chi2 = (treatmentUsers - expT) ** 2 / expT + (controlUsers - expC) ** 2 / expC;
  const pValue = 2 * (1 - normalCdf(Math.sqrt(chi2)));
  return { pValue, mismatch: pValue < 0.001 };
}
