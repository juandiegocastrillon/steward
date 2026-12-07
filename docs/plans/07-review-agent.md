# Step 7: Review agent

**Time box:** 45 min · **Depends on:** step 6 · **Spec:** [Agents](../specs/prototype-technical-spec.md#agents), [Ask vs Auto](../specs/prototype-technical-spec.md#simulation-controls)

## Goal

An Opus agent makes the launch, kill or extend call for one experiment, with confidence, evidence and risks. Server code, not the model, decides whether to act on it under Ask or Auto mode. The PM can Agree or Override.

## Tasks

### Agent (`lib/agents/review.ts`)
- [ ] Model `claude-opus-5-5`, effort `high`, adaptive thinking, `max_tokens` 8,000, cap of 8 tool calls. Server-side refusal fallback `fallbacks: "default"`.
- [ ] Tools: the six read tools from step 6, plus `submit_recommendation` with `strict: true`:
  - `decision`: `launch` | `launch_to_segment` | `kill` | `extend`
  - `segment` (optional)
  - `confidence`: 0 to 1
  - `rationale`: ≤120 words
  - `evidence`: a list of facts taken from tool results
  - `risks`
  - `what_would_change_my_mind`
- [ ] Don't force `tool_choice` (Opus 5.5 returns a 400). Name the tool in the system prompt, end the loop when it's called, and mark a run that ends without it as `failed` (still billed).
- [ ] System prompt rubric, in this order:
  1. Sample-ratio mismatch.
  2. Guardrails (tickets, latency) before the primary metric.
  3. Novelty: compare early and late windows.
  4. Peeking: an early p<0.05 isn't enough before the decision date.
  5. Segment effects that the overall number hides.
  6. Then the call and its confidence.
- [ ] Put the experiment's "Context for Claude" in the first user message, with today's sim date and the decision date.
- [ ] `POST /api/agents/review {experiment_id}`: guard → run → stream (reuse step 6).

### Acting (`lib/agents/act.ts`), in code only
- [ ] On `submit_recommendation`, insert a `recommendations` row (`user_response = pending`).
- [ ] If the experiment is in **Auto** mode, the decision is within `auto_permissions`, confidence ≥ the experiment's threshold, and no workspace guardrail blocks it: apply it to the simulated `flags` row (`rollout_pct`, `updated_by = "Claude"`) and set `acted = true`.
- [ ] Otherwise leave it for the PM.
- [ ] Unit-test the permission matrix:
  - Ask mode never acts.
  - Auto acts within its permissions.
  - Auto above the rollout limit falls back to asking.
  - Low confidence falls back to asking.

### PM response
- [ ] Recommendation card on the Review screen: decision, confidence, rationale, evidence list, risks and "what would change my mind", with Agree / Override buttons. Override asks for a one-line reason.
- [ ] `PATCH /api/recommendations/[id] {response, reason?}`: Agree applies the decision to the flag if it wasn't already applied; Override records the reason.
- [ ] On decision day, the "Ready for review" button runs Review.

## Files

`lib/agents/{review,act,prompts}.ts`, `app/api/agents/review/route.ts`, `app/api/recommendations/[id]/route.ts`, `components/RecommendationCard.tsx`.

## Done when

- On the fixed seed at each experiment's decision day, Review gets at least 5 of 6 `correct_call`s. Check with `scripts/eval.ts` from step 8, or by hand.
- A Dark mode Review on day 5 does not say launch.
- An Auto-mode run that recommends launching to 100% with permission "up to 50%" is left pending, not applied.
- A typical run costs $0.10 to $0.25 and finishes within 90 s.

## Notes

- If the eval shows a trap missed, tune the rubric prompt, not the data.
- Record one good run per trap and save it as the pre-recorded demo for visitors without the code.
