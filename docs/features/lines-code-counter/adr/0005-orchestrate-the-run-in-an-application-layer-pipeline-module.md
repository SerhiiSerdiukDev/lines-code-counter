---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-05"
feature_size: "L"
ticket: ""
---

# 0005 — Orchestrate the run in an application-layer `src/pipeline` module

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `design` pass

## Context

Repo ADR-0002 fixes the module set as `cli`, `config`, `git`, `analysis`, `report` and `shared`. It makes `analysis` pure and `src/cli/main.ts` the only composition root. This feature adds substantial orchestration with I/O-driven state. The fail-closed preflight runs its checks in a fixed order. The walk over sample points carries per-path state between points (ADR-0002). Blame runs on a bounded pool of child processes, and the run reports progress. None of this is pure, so it cannot sit in `analysis`. None of it is git-specific either, so it should not sit in `git`.

## Decision drivers

- `analysis` stays pure and unit-testable on plain data (repo ADR-0002).
- One composition root, with adapters passed as arguments and no DI container or singletons (CLAUDE.md conventions).
- The incremental re-blame rule (ADR-0002) and the preflight order behind AC-02c, AC-07, AC-15, AC-17–AC-20 and AC-22 need fast tests that do not build real repositories for every case.
- The architecture map's rule of "where new things go" should give orchestration an obvious home, for roadmap step 6 as well.

## Considered options

1. **A new `src/pipeline/` module.** It declares the ports it needs (git queries, output probe and write, a progress sink) as TypeScript interfaces. It receives the adapters from `main.ts`, runs the preflight and the sample-point walk, and calls `analysis` for every computation. Adapters satisfy the ports structurally, so they do not import `pipeline`.
2. **Orchestration inside `src/cli/`,** as a `pipeline.ts` next to `main.ts`. No new module.

## Decision outcome

**Chosen:** option 1. It keeps `cli` a thin driving port and composition root. It gives the stateful orchestration its own testable home: unit tests drive it with a fake git port, and integration tests cover the real adapters. It extends repo ADR-0002 without contradicting it, because dependencies still point inward and `analysis` stays pure.

## Consequences

**Positive**
- The re-blame rule, the preflight order and the progress cadence are unit-tested with a fake `GitPort`, without spawning git.
- Roadmap step 6 levers (a cross-run cache, sparser sampling) have a clear place to plug in.

**Negative**
- There is a seventh module. `docs/architecture-map.md` (module inventory, "where things live") and `CLAUDE.md` (module table) must be updated when this feature is implemented.
- The port interfaces add a few types up front.

**Neutral**
- Repo ADR-0002 is extended, not superseded. Its pipeline direction `cli → git → analysis → report` becomes `cli → pipeline → (git, analysis) → report`, still with `analysis` innermost.

## Links

- Spec: [[../spec.md]] US-01, US-08; AC-02c, AC-07, AC-15, AC-17–AC-20, AC-22
- SAD: [[../sad.md]] §5, §6
- Related ADR: [[0002-re-blame-only-paths-touched-since-the-previous-sample-point]]; repo [[../../../adr/0002-structure-as-pipeline-with-ports-and-adapters]]
