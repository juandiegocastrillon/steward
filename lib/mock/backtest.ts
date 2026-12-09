// The backtest: 24 past Fieldnote experiments with known 90-day outcomes. For each,
// the team's call, confidence and forecast; the "ship if p<0.05" rule's call; and
// Claude's scripted prediction, call and confidence. Rates are the primary metric's
// rate in treatment, as a share.
//
// Shaped to be honest: Claude is right more often and better calibrated than the
// team, stops more of the launches that were later rolled back than p<0.05 at the
// same false-alarm rate, and still misses some (lib/trust.test.ts pins the numbers).

export type PastCall = "launch" | "kill";

export type PastExperiment = {
  id: string;
  name: string;
  tags: string[];
  baseline: number; // control rate
  measured90d: number; // treatment's rate at 90 days
  truth: PastCall; // the call that held up at 90 days
  p05: PastCall; // ship if p<0.05 on the decision date
  team: { call: PastCall; confidence: number; predicted: number };
  claude: { call: PastCall; confidence: number; predicted: number; low: number; high: number };
};

type Row = [
  id: string,
  name: string,
  tags: string[],
  baseline: number,
  measured: number,
  truth: PastCall,
  p05: PastCall,
  claudeCall: PastCall,
  claudeConf: number,
  claudePred: number,
  claudeHalfWidth: number,
  teamCall: PastCall,
  teamConf: number,
  teamPred: number,
];

const ROWS: Row[] = [
  ["ob-1", "Welcome video", ["onboarding"], 0.28, 0.292, "launch", "launch", "launch", 0.85, 0.29, 0.006, "launch", 0.8, 0.298],
  ["ob-2", "Template gallery", ["onboarding"], 0.29, 0.306, "launch", "launch", "launch", 0.9, 0.304, 0.006, "launch", 0.85, 0.312],
  ["ob-3", "Progress bar", ["onboarding"], 0.3, 0.309, "launch", "launch", "launch", 0.8, 0.311, 0.007, "launch", 0.8, 0.318],
  ["ob-4", "Sample workspace", ["onboarding"], 0.3, 0.307, "launch", "kill", "launch", 0.7, 0.305, 0.006, "kill", 0.6, 0.302],
  ["ob-5", "Invite nudge", ["onboarding"], 0.27, 0.283, "launch", "launch", "launch", 0.88, 0.281, 0.006, "launch", 0.85, 0.29],
  ["ob-6", "Shorter signup form", ["onboarding"], 0.31, 0.318, "launch", "launch", "kill", 0.7, 0.312, 0.006, "launch", 0.8, 0.325],
  ["ob-7", "Gamified streaks", ["onboarding"], 0.3, 0.299, "kill", "launch", "kill", 0.75, 0.302, 0.006, "launch", 0.85, 0.316],
  ["ob-8", "Tooltip tour", ["onboarding"], 0.29, 0.288, "kill", "kill", "kill", 0.9, 0.29, 0.006, "kill", 0.7, 0.295],
  ["ob-9", "Welcome email drip", ["onboarding"], 0.3, 0.301, "kill", "launch", "kill", 0.8, 0.3, 0.006, "launch", 0.8, 0.314],
  ["ob-10", "Skip-setup button", ["onboarding"], 0.3, 0.294, "kill", "kill", "kill", 0.85, 0.296, 0.006, "kill", 0.75, 0.3],
  ["se-1", "Fuzzy matching", ["search"], 0.54, 0.556, "launch", "launch", "launch", 0.87, 0.553, 0.008, "launch", 0.85, 0.566],
  ["se-2", "Result previews", ["search"], 0.55, 0.562, "launch", "launch", "launch", 0.82, 0.559, 0.008, "launch", 0.8, 0.57],
  ["se-3", "Recent searches", ["search"], 0.55, 0.548, "kill", "kill", "kill", 0.9, 0.55, 0.008, "kill", 0.7, 0.556],
  ["se-4", "Index compression", ["search", "performance"], 0.56, 0.553, "kill", "launch", "kill", 0.85, 0.556, 0.008, "launch", 0.85, 0.572],
  ["se-5", "Search as you type", ["search", "performance"], 0.55, 0.549, "kill", "kill", "kill", 0.6, 0.552, 0.008, "kill", 0.65, 0.556],
  ["pr-1", "Annual toggle on by default", ["pricing", "billing"], 0.08, 0.084, "launch", "launch", "launch", 0.75, 0.083, 0.003, "launch", 0.85, 0.088],
  ["pr-2", "Seat-based trial", ["pricing", "billing"], 0.06, 0.058, "kill", "launch", "kill", 0.7, 0.059, 0.003, "launch", 0.8, 0.066],
  ["pr-3", "Price anchoring", ["pricing"], 0.06, 0.059, "kill", "launch", "launch", 0.6, 0.063, 0.003, "launch", 0.85, 0.067],
  ["pr-4", "Usage-based add-on", ["pricing", "billing"], 0.05, 0.053, "launch", "kill", "kill", 0.55, 0.051, 0.003, "kill", 0.6, 0.051],
  ["pr-5", "Checkout redesign", ["pricing", "billing"], 0.06, 0.06, "kill", "kill", "kill", 0.8, 0.06, 0.003, "kill", 0.7, 0.063],
  ["ui-1", "Compact sidebar", ["ui"], 0.4, 0.398, "kill", "kill", "kill", 0.8, 0.401, 0.008, "kill", 0.7, 0.404],
  ["ui-2", "Command palette", ["ui"], 0.4, 0.409, "launch", "launch", "launch", 0.8, 0.407, 0.008, "launch", 0.8, 0.414],
  ["ui-3", "Bigger default font", ["ui"], 0.41, 0.409, "kill", "launch", "kill", 0.65, 0.411, 0.008, "launch", 0.75, 0.42],
  ["ui-4", "Color themes", ["ui"], 0.4, 0.399, "kill", "kill", "launch", 0.55, 0.405, 0.008, "kill", 0.6, 0.402],
];

export const BACKTEST: PastExperiment[] = ROWS.map(
  ([id, name, tags, baseline, measured90d, truth, p05, cc, cConf, cPred, hw, tc, tConf, tPred]) => ({
    id,
    name,
    tags,
    baseline,
    measured90d,
    truth,
    p05,
    team: { call: tc, confidence: tConf, predicted: tPred },
    claude: { call: cc, confidence: cConf, predicted: cPred, low: cPred - hw, high: cPred + hw },
  }),
);
