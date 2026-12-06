---
id: T44
title: "Measure the progress cadence on a slowed built-CLI run, opt-in and on a schedule"
layer: "tests"
deps: ["T43"]
blocks: ["T45"]
acs: []
files_hint: ["test/integration/progress/cadence.test.ts", ".github/workflows/cadence.yml"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06"
findings: ["G-19"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T44 — Measure the progress cadence on a slowed built-CLI run, opt-in and on a schedule

## Place in the sequence

- **Blocked by:** T43 · **Source:** review 2026-12-06 (G-19), verdict Fix now.

## Definition of Done

An opt-in test (env flag) runs the built CLI with a slow git shim for about 25 s and asserts no gap over 10 s between progress lines after the 10 s mark; a scheduled and manually triggered CI workflow runs it.

## Findings (verbatim)

### G-19 [stage-1] The automated measurement for the progress-cadence NFR does not exist
- **Where:** spec.md:293, test-plan.md:137 and :147, `.github/workflows/ci.yml` (no `schedule` trigger). **AC:** n/a (spec §6 progress NFR).
- **Problem:** the spec names "an integration test with a slowed fixture". Only the fake-clock unit tests exist (`test/unit/pipeline/run.test.ts:196`, `test/unit/pipeline/progress.test.ts`), and no scheduled or pre-release job runs the ~25 s scenario.
- **Suggested:** add a built-CLI test that slows the run to about 25 s (e.g. a slow `git` shim on PATH that delegates to the real git), asserts the longest gap between progress lines on stderr after the 10 s mark is ≤ 10 s, and is gated behind an opt-in environment flag. Add a scheduled CI workflow (and a manual trigger) that runs it.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-19, verbatim`
