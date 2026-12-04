---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-04"
feature_size: "n/a (foundation)"
ticket: ""
---

# 0002 — Structure the code as a pipeline with a pure analysis core and git/report adapters

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `survey` foundation session

## Context

The tool does one job, from top to bottom: sample history, list files, blame them, classify and aggregate, then render HTML. The code layout decides where future features go, and whether the counting logic can be tested without a real repository.

## Decision drivers

- Counting rules (file-type mapping, noise exclusion, author attribution, month and year aggregation) are where most bugs will be. They need fast unit tests on plain data.
- Git access and file writing are side effects and should be easy to swap or fake.
- It is a small, single-purpose CLI, so full hexagonal ceremony (separate app, ports and infra per module) would be overkill.

## Considered options

1. **Pipeline + light ports/adapters**: `src/cli` (composition root) → `src/git` (adapter) → `src/analysis` (pure) → `src/report` (adapter), plus `src/config` and `src/shared`.
2. **Full hexagonal modules**: `domain/app/infra/ports` folders per module.
3. **Flat script**: a handful of files with no layering.

## Decision outcome

**Chosen:** pipeline + light ports/adapters. It keeps `analysis` pure and unit-testable and gives every new feature an obvious home, without the per-module boilerplate of full hexagonal. A flat script would mix git I/O into the counting logic.

## Consequences

**Positive**
- `src/analysis` is covered by plain-data unit tests, and integration tests cover only the adapters and the CLI end to end.
- There is one composition root (`src/cli/main.ts`), so wiring is easy to read.

**Negative**
- Data has to be passed explicitly between stages (no shared mutable state), which means more types up front.

**Neutral**
- If the tool grows (for example, a second output format), more adapters can sit next to `src/report` without restructuring.

## Links

- Architecture map: [[../architecture-map.md]] §Module inventory, §Conventions
- Related ADR: [[0001-use-typescript-on-node-24]]
