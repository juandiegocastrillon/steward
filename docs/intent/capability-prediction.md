# Capability prediction: judgment without a checker

> Source of truth: [Capability prediction: judgment without a checker](https://claude.ai/artifact/8Zdrbfit7zbcyKUtYyy4Ly). Exported 2026-12-07; edit there or here, but keep them in sync.

Dec 6, 2026 · @Juan Diego

## Background

Today, models execute long tasks well when a quantifiable reward confirms success, often with tactics using multi-agent systems with a coordinator/executor, compaction, and context engineering. However, even with a push towards delegation on long-running tasks, capabilities improve more slowly when they are hard to evaluate, for the following two reasons:

1. Some need expert judgment to grade, because no rule says whether the work is good, and model graders still overrate convincing work.
2. Others are expensive to test realistically, often because the outcome takes days or weeks of real time to arrive.
   - **Wall-clock time:** the result shows up days or weeks later (retention after a launch, incidents after a deploy), so each graded example is slow to collect.
   - **Few trials:** each decision happens once in the real world. Unlike a game, it can't be replayed millions of times, and you never see what the other choice would have done.
   - **Real stakes:** the test spends real customers' time, money or uptime, so you can't explore freely to learn.
   - **Costly environments:** a realistic test needs the real data, tools, history and permissions of a specific team, which is expensive to build and hard to reuse.
   - **Noisy outcomes:** results mix many causes (seasonality, campaigns, outages), so one outcome is a weak signal about whether the call was good.

## The Hypothesis

By the end of 2027, the hypothesis is that frontier models may be trusted to make more decisions alone in long-running work where the environment has the 2 properties outlined above, as long as a wrong decision can be undone cheaply. Models will learn to judge well from those outcomes, and teams will let agents act within a written policy instead of reviewing every step.

The capability matures from recommending to acting, and each step is earned with a measured track record rather than granted up front:

1. **Notice (today).** Models flag subtle issues from telemetry, as Anthropic's superfans do. People decide everything.
2. **Recommend (about 6 months).** Models recommend act, wait or escalate, with evidence and a stated confidence, in observe-only mode. Their calls are scored against what people decided and against the outcomes that arrive later.
3. **Act within policy (about 12 months).** Where the record is good, models act alone on decisions a written policy allows and that can be undone. People handle exceptions and anything irreversible.
4. **Widen the policy (2027 onward).** Autonomy is granted per decision, based on how risky it is and on the model's calibrated record on similar decisions, the same path Claude Ship uses from observe-only mode to approvals.

## Evidence

- **Frontier models are doubling the time horizon every 3 months****.** On tasks that can be checked automatically, frontier models finish work of about 27 human-hours half the time, doubling roughly every 3.6 months ([METR, Nov 2026](https://metr.org/blog/2026-11-20-q4-2026-capability-update/), verifiable subset).
- **The judgment gap is measured and closing.** On METR's expert-judgment task, models now beat experts who spend 5 minutes per item but not those who spend 15. Model graders still overrate work from equal or stronger models by about 0.2 on a 0–1 scale (same source).
- **Labs have strong reasons to fix graders.** Models trained against weak graders learn "grader sycophancy" and misbehave elsewhere ([Anthropic, Aug 2026](https://alignment.anthropic.com/2026/reward-seeker/)), so better judgment is a safety priority, not only a product one.
- **Fixes work where a reference answer exists.** Having the judge solve first cut false passes from 72% to 1% ([preprint, Jul 2026](https://arxiv.org/abs/2607.05904)). The open step is cases where the reference arrives later, from the real world.
- **Anthropic is building long-running, judgment-heavy agents.** Claude Ship reviews, fixes and approves pull requests under a written policy, starting in observe-only mode ([VKTR, Nov 2026](https://www.vktr.com/ai-platforms/anthropics-claude-ship-lets-ai-review-fix-and-approve-pull-requests/)). Claude "superfans" watch single components and "detect subtle and novel issues" alerts miss ([Anthropic](https://www.anthropic.com/engineering/redesigning-source-control)). Claude Code Projects adds a coordinator that runs work in parallel ([DevOps.com](https://devops.com/anthropic-adds-a-coordinator-to-claude-projects-for-running-ai-work-in-parallel/)), and Dynamic Workflows runs hundreds of sub-agents on one task ([TechCrunch, May 2026](https://techcrunch.com/2026/05/28/anthropic-releases-opus-4-8-with-new-dynamic-workflow-tool/)). Anthropic's engineering posts on [harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) and [long-running apps](https://www.anthropic.com/engineering/harness-design-long-running-apps), and its [managed agents](https://www.anthropic.com/engineering/managed-agents) work, focus on keeping agents on track over long runs, including separate evaluator agents that judge whether work is actually done.

## Characteristics

If the capability works, a model on a long-running task can do the following:

- **Catch what the metrics miss.** Given a result that passes every written check, it spots when the result is wrong, gamed or risky (a novelty effect, a win in one segment hiding a loss in another, signups rising while retention falls) and shows the evidence.
- **Notice what nobody wrote a rule for.** It watches signals outside the stated metrics, such as support tickets, other teams' numbers and outside events, and raises the ones that matter without flooding people with alerts.
- **Choose between act, wait and ask.** It decides whether to proceed, gather more data or escalate, and it escalates anything irreversible or too uncertain.
- **State calibrated confidence.** When it says it is 80% sure, it is right about 80% of the time on the outcomes that arrive later. This is what lets teams hand over decisions.
- **Learn from few, delayed outcomes.** Each decision's later result sharpens its judgment for that team, without needing millions of trials.
- **Run cheaply and continuously.** A small model watches, and a frontier model is called only at decision points.

In terms of three layers of checking (rules code can check, checks that need judgment, and problems nobody wrote a rule for), software already handles the first. This capability covers the second and third. It shows up first where telemetry is rich, decisions can be undone and outcomes eventually appear in data: product experiments, deploys and support operations.

## Limitations and readiness

**Still failing in 12 months:** grading convincing work from an equal or stronger model; open strategic calls, such as which of ten product bets to explore first; counterfactuals; and self-reinforcement, where a model trained on its own verdicts learns to fool itself.

**Readiness (early product):** stage 1 of the hypothesis works today and stage 2 is within reach in about 6 months. Stage 3 depends as much on teams granting trust as on the model, which is why the product has to make every call visible, scored and undoable.

**What would prove this wrong:** on past product experiments with known 90-day outcomes, a model reviewer in late 2027 fails to beat both the team's own calls and a "ship if p < 0.05" rule at catching launches later reversed, at a similar false-alarm rate.

*How agents work, the workarounds teams use today, and why rubrics don't close the gap:* [Background (appendices)](capability-prediction-appendices.md)
