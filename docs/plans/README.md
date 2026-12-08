# Plans

One plan per build step from [the spec](../specs/prototype-technical-spec.md#build-plan-deploy-and-risks). After step 3 there is a hosted, gated app, and each later step adds to it. Each plan has a goal, a task checklist, the files it touches, and a "Done when" test.

| # | Plan | Depends on |
| --- | --- | --- |
| 1 | [Skeleton and hosting](01-skeleton-and-hosting.md) | — |
| 2 | [Sign-in and access gate](02-access-gate.md) | 1 |
| 3 | [Seed and simulator](03-seed-and-simulator.md) | 1 |
| 4 | [Screens](04-screens.md) | 3 |
| 5 | [Cost guard](05-cost-guard.md) | 2 |
| 6 | [Monitor agent](06-monitor-agent.md) | 3, 4, 5 |
| 7 | [Review agent](07-review-agent.md) | 6 |
| 8 | [Trust analytics and docs](08-trust-analytics-and-docs.md) | 7 |

No real API key goes into the app until step 5 is done. Steps 6 to 8 are the only ones that spend money.
