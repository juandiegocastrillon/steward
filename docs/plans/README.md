# Plans

One plan per build step from [the spec](../specs/prototype-technical-spec.md#build-plan-deploy-and-risks). The whole build is about 5.5 hours. After step 3 there is a hosted, gated app, and each later step adds to it. Each plan has a goal, a task checklist, the files it touches, and a "Done when" test.

| # | Plan | Time | Depends on |
| --- | --- | --- | --- |
| 1 | [Skeleton and hosting](01-skeleton-and-hosting.md) | 45 min | — |
| 2 | [Access gate](02-access-gate.md) | 15 min | 1 |
| 3 | [Seed and simulator](03-seed-and-simulator.md) | 75 min | 1 |
| 4 | [Screens](04-screens.md) | 60 min | 3 |
| 5 | [Cost guard](05-cost-guard.md) | 30 min | 2 |
| 6 | [Monitor agent](06-monitor-agent.md) | 30 min | 3, 4, 5 |
| 7 | [Review agent](07-review-agent.md) | 45 min | 6 |
| 8 | [Trust analytics and docs](08-trust-analytics-and-docs.md) | 30 min | 7 |

No real API key goes into the app until step 5 is done. Steps 6 to 8 are the only ones that spend money.
