# CLAUDE.md

Start with these:

- [README.md](README.md): what the prototype is, the tour, and how to run it locally.
- [docs/specs/prototype-technical-spec.md](docs/specs/prototype-technical-spec.md): the technical spec and source of truth for the design (system diagram, data model, scripted agents, screens and routes, build plan).
- [docs/plans](docs/plans): one plan per build step.

Main code entry points: `lib/mock/` (the agent scripts), `lib/agents/` (running a script and acting on its call) and `lib/trust.ts` (scoring and Trust analytics).

When a change departs from the spec, update the spec in the same change.

@AGENTS.md
