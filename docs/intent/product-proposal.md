# Product proposal: Claude Steward

> Source of truth: [Product proposal: Claude Steward](https://claude.ai/artifact/15dXDCPYgwVDcGvvDP6pzQ). Exported 2026-12-07; edit there or here, but keep them in sync.

Dec 6, 2026 · @Juan Diego

## Summary

Claude Steward does for product experiments what Claude Ship does for pull requests. Claude sets up and watches experiments, reviews results for the mistakes metrics hide, and launches or kills changes within limits the team sets for each experiment. The bet is that within 12 months Claude can make the judgment calls between a metric and a decision well enough to be trusted with the reversible ones. That makes a team's limited customer traffic count: losers stop early, misread wins don't ship, and launched wins hold up. It is sold to heads of product and growth as a Claude Enterprise add-on, and it works through the experimentation and analytics tools teams already use.

## Why this product

A product that shows off the predicted capability has to meet these requirements. Product experiments meet all of them:

- **The capability is the bottleneck.** Running tests is automated. Deciding what results mean and what to do next is not.
- **Feedback is slow, scarce and fuzzy.** Outcomes arrive weeks later, each decision happens once, and "good" mixes several goals. These are the conditions in which a test can't replace judgment.
- **Real outcomes eventually arrive as data,** so every call can be graded later and the model's track record measured.
- **Decisions can be undone cheaply.** Each change sits behind a flag, so autonomy can be granted one experiment at a time.
- **There is a system of record.** The experimentation platform plays the role GitHub plays for Claude Ship.
- **It fits Anthropic's product shape.** It extends Claude Ship's pattern inside the Claude suite, and no Anthropic product or partnership covers it.
- **The risk is manageable.** There are no protected or regulated decisions.
- **It can be shown quickly,** in a prototype on simulated data.

### How the product uses each characteristic of the capability

| Characteristic (from the capability prediction) | Where it shows up in this product |
| --- | --- |
| Catch what the metrics miss | The Review flags an onboarding test that won on activation but cut retention |
| Notice what nobody wrote a rule for | A Monitor sees billing tickets double during a checkout test |
| Choose between act, wait and ask | The Review recommends launch, extend, kill or escalate |
| State calibrated confidence | Every recommendation carries a confidence, scored later in the Audit |
| Resist convincing work | The Review recomputes from raw data, and the agent that set up a test never grades it |
| Learn from few, delayed outcomes | The Audit records each call's 30- and 90-day outcome for that team |
| Mature from recommending to acting | Each experiment runs in Ask or Auto mode; Claude suggests Auto only where its audited record on similar experiments supports it |
| Run cheaply and continuously | Small-model Monitors watch; a frontier-model Review runs at decision points |

## User and problem

**User:** product managers and growth teams at software companies that already run experiments on a feature-flag and analytics platform (for example Amplitude or PostHog).

**Buyer:** the head of product or growth.

**User Story****:** Maya, a PM at a 300-person SaaS company, has 30 hypotheses in a backlog and runs four experiments this quarter. Each needs a spec, an engineer to wire the flag, an analyst to define metrics, two to four weeks of watching, and a readout meeting. Last quarter her onboarding test "won" on activation; six weeks later the cohort's retention was lower, and nobody connected the two.

**The bottleneck is making the right decisions on current and upcoming experiments to meet the business's goals.** Three kinds of decision go wrong:

- **What runs next:** most hypotheses never get tested, because each hypothesis costs scarce customer adoption time. When a result comes in, nobody revisits whether the queued tests still make sense.
- **What a result means:** metrics that look clear are easy to misread or game. Common traps are stopping early on a lucky spike, novelty effects, a win in one segment hiding a loss in another, and a proxy (signups) rising while the real goal (retention) falls.
- **Whether a launch is still working:** the real outcome often arrives weeks after the launch decision, when no one is still watching.

## Why now, and why Anthropic

**Why now:**

- **Judgment is the remaining gap.** Running and reading tests is largely automated. Noticing what the metrics hide is not (see the capability prediction).
- **Watching is cheap.** A small model monitors, and a frontier model is called only at decision points.
- **Demand is proven; trust is not.** Amplitude's AI Agents form hypotheses and run experiments, but "will never make customer-facing changes without your approval" ([Amplitude, Jun 2025](https://amplitude.com/es-es/press/ai-agents)).

**Why Anthropic:**

- **It is Claude Ship's pattern, applied to product.** Review, steward, written policy and observe-only mode already exist for code ([VKTR, Nov 2026](https://www.vktr.com/ai-platforms/anthropics-claude-ship-lets-ai-review-fix-and-approve-pull-requests/)), so customers have a familiar path to trust.
- **Anthropic already does this internally.** Claude "superfans" watch components and catch "subtle and novel issues" that alerts miss ([Anthropic](https://www.anthropic.com/engineering/redesigning-source-control)). This product gives every feature a Monitor.
- **Analytics vendors are a channel, not a rival.** Flags, analytics, tickets and docs live in different tools, and a vendor's own agent sees only its own data. Layer-3 checks need all of them, which Claude reaches through MCP. Vendors stay the system of record and gain API usage; Anthropic owns judgment and policy.
- **Trust matters when acting on customers' users.** Changing live experiences needs a model that refuses dark patterns and explains itself.

## v1

| Component | What it does | Claude Ship equivalent |
| --- | --- | --- |
| Experiment Planner | Turns each queued hypothesis into a spec (variant, flag, metrics, sample size, stop rule), and flags when new results change the case for it | PR Steward |
| Feature Monitors | A small model per running experiment watches analytics and support tickets, and flags anything unusual with evidence | Anthropic's internal superfans |
| Experiment Review | At each decision point, a frontier model recomputes results from raw aggregates, runs the checks below, and recommends launch, extend, kill or escalate | Code Review |
| Experiment mode and config | Each experiment has a mode, Ask or Auto, and a structured config: what Claude may do alone, traffic cap, minimum confidence, guardrails and who to escalate to. Workspace rules (pricing and billing always Ask, no dark patterns) can be tightened per experiment, never loosened | Claude Approvals |
| Ask mode (default) | Claude recommends at each decision point and a PM approves. Claude suggests Auto for an experiment only when its audited record on similar, equally risky experiments is strong | Observe-only mode; ask and auto modes in Claude Code |
| Audit and trust analytics | Records each recommendation with its predicted effect, then the measured effect 30 and 90 days later | (new) |

**What the Review checks:** layer 1, the pre-registered sample size, significance and guardrail thresholds. Layer 2: early stopping or repeated peeking, novelty effects, segment reversals, proxy-versus-goal conflicts, dark patterns, and data quality (group sizes, logging changes). Layer 3: signals outside the experiment's metrics (tickets, reviews, other teams' metrics), outside events (holidays, campaigns, outages), and who is affected if the call is wrong.

**Trust requirements:** each recommendation shows its evidence, its confidence and what would change its mind. Escalations go to a named person, and overrides are recorded. Every action is a flag with automatic rollback and a team-wide stop switch, and everything is logged. The agent that set up an experiment never grades it.

**Data:** aggregates only, no individual user records. The Audit belongs to the customer and is not used for training by default, consistent with Anthropic's commercial terms. Customers can opt in to share anonymized decision-and-outcome pairs.

**Scope:** web and in-app experiments on one analytics platform and one flag system, through MCP; company docs read-only. **Not in v1:** generating new hypotheses or setting goals, pricing changes, writing production code, cross-platform attribution.

**Pricing (assumption to test in pilots):** a per-team add-on to Claude Enterprise, with model usage included up to a cap.

**Success metrics (3 pilot teams, 8 weeks):**

- **Backtest first.** On each team's past experiments with known 90-day outcomes, the Review catches more of the launches later reversed than both the team's actual calls and a "ship if p < 0.05" rule, at a similar false-alarm rate, reported against the base rate of reversals.
- **Live, in Ask mode:** Claude catches at least one issue per team that the team missed, with fewer than one false alarm per experiment.
- **Trust:** at least one team runs low-risk experiments in Auto mode, with zero actions outside their configuration.

**Kill it if:** the backtest doesn't beat the p < 0.05 rule, PMs override more than 30% of recommendations after 4 weeks, or no team runs any experiment in Auto mode after 8 weeks.

## How it ships

The product needs context from many places: the codebase, company docs, product analytics, feature flags and support tickets. Anthropic would not build those integrations itself. It would assemble what already exists:

- **One required source, the rest optional.** v1 needs one experimentation and analytics platform, as Claude Ship needs GitHub. Docs, tickets and the codebase add context for the checks that need judgment, but none is required to start.
- **Partners provide the analytics and flag connectors.** Amplitude already publishes an MCP server listed in Claude's connector directory ([Amplitude](https://amplitude.com/docs/amplitude-ai/amplitude-mcp), [Claude](https://claude.com/marketplace/connectors/amplitude)), and PostHog has one too ([PostHog](https://posthog.com/blog/best-mcp-servers-for-startups)). Launch with partners whose servers exist and co-market with them.
- **Claude's existing connectors cover the rest.** Company docs, chat and tickets come through connectors customers already enable for Claude. The codebase comes through Claude Code and Claude Ship, which already have repository access.
- **It runs as a hosted agent service, like Claude Ship, not as a plugin.** A plugin only acts while someone is chatting. Multi-day work runs on Claude Managed Agents, Anthropic's hosted harness for long-running, asynchronous agents. Its sessions are stateful, "resume cleanly after pauses", and connect to MCP servers, and it supports recurring runs on a schedule ([Claude docs](https://platform.claude.com/docs/en/managed-agents/overview)). Monitors run on a schedule, the Review is triggered when an experiment reaches a decision point, and the Audit and each experiment's configuration persist between runs. So "multi-day" means many short, scoped runs sharing durable state, not one session holding weeks of context. PMs see recommendations and approve them in Claude and Slack.
- **Permissions are narrow.** Everything is read-only except one write: turning a flag on or off within the experiment's configuration, through the flag platform's API.

## Risks and tradeoffs

**Risk 1: few decisions a day.** True, but the constraint is customer exposure, not the number of decisions. Every test spends users' time and traffic, and Monitors also watch every launched feature daily. The unknown is how much traffic teams waste on misread or overlong tests. Validate it in interviews before building further: ask how many of last year's tests were inconclusive or later reversed.

**Risk 2: the PM tool stack is varied, unlike coding.** See "How it ships". v1 requires only one experimentation platform as the system of record. Every other source is optional, read-only context that improves the checks but isn't needed to start.

**Other risks:**

- **Flattering its own results:** the Review recomputes from raw aggregates before reading any summary, by analogy with the "solve first" fix for graders.
- **Alert fatigue:** Monitors escalate only with evidence, and noisy flags count against them.
- **Dark patterns:** workspace rules forbid trading user harm for a metric, and no experiment's configuration can override them.
- **Missing context:** if a team connects only its analytics platform, the checks for problems nobody wrote a rule for go partly blind, and Claude can miss the issues the product promises to catch. The product shows which sources are connected, lowers its stated confidence when key sources are missing, and won't suggest Auto mode for experiments that depend on a missing source.

**Tradeoffs:** Haiku-class Monitors and an Opus-class Review, because watching must be cheap and decisions are rare. Partner on analytics, and own judgment and policy.

## Full potential

PMs move from monitoring dashboards to choosing bets and setting policy. The same engine extends to support operations, changes to production AI agents and growth spend. Once the Audit shows Claude is calibrated, it can extend to choosing what to test.

## Prototype

A hosted web app that shows the Review beating a dashboard rule on simulated experiments, buildable in 4–6 hours.

- **Simulator:** generates experiments for a fictional SaaS app from a random seed. Each has daily aggregates (signups, activation, retention, tickets, refunds) and, at random, one planted trap: novelty effect, early peeking, segment reversal, proxy-versus-goal conflict or guardrail breach. Some are clean wins or losses.
- **Screens:** an experiment board; the Review's recommendation with its reasoning and evidence; an Ask or Auto mode per experiment with an editable configuration; a trust-analytics view of Claude's calibration; and a "skip ahead 90 days" control that reveals outcomes and scores each call in the Audit. Monitors and connectors are stubbed.
- **Scoreboard:** across many seeds, bad launches let through and good launches blocked, for Claude's Review versus a "ship if p < 0.05" rule. Because the traps are generated at random, not hand-written, the result isn't staged.
- **Stack:** Next.js on Vercel, the Anthropic TypeScript SDK with tool use, an Opus-class model for the Review, SQLite for the Audit. A command-line script runs the same evaluation for the repo.
