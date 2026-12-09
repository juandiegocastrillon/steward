# Plans

One plan per build step from [the spec](../specs/prototype-technical-spec.md#build-plan). Each plan has a goal, a task checklist and a "Done when" test.

| # | Plan | Depends on |
| --- | --- | --- |
| 1 | [Skeleton and hosting](01-skeleton-and-hosting.md) | — |
| 2 | [Access gate](02-access-gate.md) (removed in step 6) | 1 |
| 3 | [Seed and simulator](03-seed-and-simulator.md) | 1 |
| 4 | [Screens](04-screens.md) | 3 |
| 5 | [Cost guard](05-cost-guard.md) (removed in step 6) | 2 |
| 6 | [Remove the cost guard and sign-in](06-remove-guard-and-sign-in.md) | 5 |
| 7 | [Scripted agents and the Decision screen](07-scripted-agents-and-decision.md) | 6 |
| 8 | [Audit, Trust analytics and backtest](08-audit-trust-and-backtest.md) | 7 |

Steps 6 to 8 are built in parallel and merged in order. The agents are scripted, so no step calls the Claude API.
