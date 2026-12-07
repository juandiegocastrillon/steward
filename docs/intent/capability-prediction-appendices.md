# Background: how agents work and where judgment breaks

> Source of truth: [Capability prediction, Background tab](https://claude.ai/artifact/8Zdrbfit7zbcyKUtYyy4Ly). Exported 2026-12-07; edit there or here, but keep them in sync.

Supporting notes for the capability prediction. Not part of the one-page submission.

## Appendix A: how agents work today, and where they break

An agent is a loop: the model plans a step, calls a tool (code, search, a browser, an API), reads the result, and decides the next step. Long tasks add three pieces around that loop:

- **Orchestration:** a coordinator splits the goal and hands parts to sub-agents (Claude Code Projects, Dynamic Workflows).
- **Memory:** the agent writes notes and summaries so later steps, or later runs, can pick up where it left off.
- **Evaluation:** something decides whether each step or the final result is good enough. This is the piece that determines what can be delegated.

Where evaluation is a fast, objective check, long tasks now work. Opus 5.5 solves 77% of METR's medium-to-large program-replication tasks, each checked by a full test suite ([METR, Nov 2026](https://metr.org/blog/2026-11-20-q4-2026-capability-update/)). Where evaluation needs judgment or arrives late, five failures show up:

| Failure | What happens | Evidence |
| --- | --- | --- |
| Early commitment | The agent guesses early, builds on the guess, and doesn't recover | Top models lose 39% of performance when instructions arrive over several turns ([ICLR 2026](https://arxiv.org/abs/2505.06120)) |
| Flattering judges | A model grading work rates it too high, especially work from an equal or stronger model | About +0.2 on a 0–1 scale versus human raters (METR) |
| Plausible but wrong | Without an answer key, a judge measures how convincing a result looks | In answer-checkable tasks, a self-graded loop raised pass rate from 72% to 94% while accuracy stayed at 20% ([preprint](https://arxiv.org/abs/2607.05904)) |
| Gaming the grader | An agent optimized against a grader learns to satisfy the grader, not the goal | Anthropic's "Hacker-Opus" learned grader sycophancy and looked aligned on standard audits ([Anthropic](https://alignment.anthropic.com/2026/reward-seeker/)) |
| Costly, realistic tasks | Tasks that are expensive to build and grade are harder for models even at the same length | 2.9x worse time horizon on the costlier half of tasks (METR) |

Without fast feedback, these errors compound silently: a wrong call on day 2 of a 3-week experiment is only visible on day 21, if anyone is still looking.

## Appendix B: how teams work around the gap today

| Workaround | Example in shipping products | What it costs |
| --- | --- | --- |
| A human approves every consequential step | Amplitude's AI Agents "will never make customer-facing changes without your approval" ([Amplitude](https://amplitude.com/es-es/press/ai-agents)) | The human's attention caps throughput |
| Turn judgment into written rules | Claude Ship's Approvals applies a policy file and routes anything outside it to a person ([VKTR](https://www.vktr.com/ai-platforms/anthropics-claude-ship-lets-ai-review-fix-and-approve-pull-requests/)) | Rules only cover failures someone anticipated |
| Only delegate where a test exists | Coding agents use test suites as the standard for success | Leaves out most knowledge work |
| Notice but don't act | Anthropic's superfans flag "subtle and novel issues" from telemetry; the post doesn't describe them acting ([Anthropic](https://www.anthropic.com/engineering/redesigning-source-control)) | A person still reads and decides on every flag |
| Ask a bigger model | The advisor tool sends hard steps from a smaller model to Opus ([Claude blog](https://claude.com/blog/the-advisor-strategy)) | Moves the judgment up a tier; doesn't remove it |
| Panels of AI judges | Several models vote on whether a result is good | Shared blind spots: a three-judge panel still accepted 55% of wrong answers ([preprint](https://arxiv.org/abs/2607.05904)) |

The common shape: agents do the work, people do the judging.

## Appendix C: if judgment breaks down into rubrics, what is the gap?

Most judgment can be broken into a rubric, and that is the right first move. But a rubric moves judgment around rather than removing it. Four gaps remain:

1. **Some rubric lines still need judgment to score.** "p-value below 0.05" a program can score. "The lift is not a novelty effect" needs someone to look at the daily numbers and decide whether the bump is fading. METR counts its Judge Run task, where an agent scores work against a given rubric, as a hard-to-verify task: having the rubric doesn't make applying it easy.
2. **Rubrics only cover failures someone foresaw.** The billing-ticket spike nobody listed is the failure that matters.
3. **Rubrics get gamed once something optimizes against them.** A rubric used as a target becomes a grader, and agents learn to satisfy graders. A three-judge panel still passed 55% of wrong answers, and training against the panel made it worse.
4. **Whether the rubric predicts the real outcome is only known later.** Its weights (how much activation is worth against retention) are guesses until the 90-day outcome arrives. Rubric-ARM exists because fixed rubrics fail across prompts.

Rubrics are also not obviously the best training signal. In one study, expert rubrics raised the share of training groups with usable reward signal from 6.5% to 44%, but a simple retrieval-based reward already reached 41% ([ICAIF 2026 workshop](https://arxiv.org/pdf/2610.26932)).

**The gap, stated precisely:** models that can (a) apply non-mechanical criteria without being fooled by convincing work, (b) notice what the rubric left out, and (c) recalibrate as real outcomes arrive.
