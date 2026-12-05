---
id: T34
title: "Run every US-08 stop on the built CLI with the read-only check, and close the AC-07 and git-minimum documentation gaps"
layer: "tests"
deps: ["T29", "T31"]
blocks: []
acs: ["AC-07", "AC-17", "AC-18", "AC-19", "AC-21", "AC-22"]
files_hint: ["test/integration/safety/safety.test.ts", "test/integration/fidelity/fidelity.test.ts", "docs/features/lines-code-counter/tasks.json", "docs/features/lines-code-counter/tasks/", "docs/features/lines-code-counter/contracts/cli.md", "docs/features/lines-code-counter/sad.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-05"
findings: ["F-05", "F-07", "F-08"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T34 — Run every US-08 stop on the built CLI with the read-only check, and close the AC-07 and git-minimum documentation gaps

## Place in the sequence

- **Blocked by:** T29, T31 · **Source:** review 2026-12-05 (F-05, F-07, F-08), verdict Fix now.

## Definition of Done

Built-CLI cases for bad config (3), not a clone / bare / empty (8), shallow and partial (9), unreadable repo (11), each with one stderr line, no report and the repo unchanged; the AC-14 run checks the repo is unchanged; AC-07's regex covers the reason and T13/T21 list AC-07; cli.md §6 and sad.md §2 record git 2.45.0 (--no-lazy-fetch).

## Findings (verbatim)

### F-05 [stage-1] Several US-08 stops are never run end to end on the built CLI, and the read-only check is missing on those failure paths
- **Where:** `test/integration/safety/safety.test.ts:72-110`, `test/integration/fidelity/fidelity.test.ts:138-143`; test-plan.md lines 83, 87, 89, 94. **AC:** AC-17, AC-18, AC-19 (reading), AC-21, AC-22.
- **Problem:** the built CLI never runs these cases: bad config (exit 3), not a clone / bare / empty (exit 8), shallow and partial clone (exit 9), and an unreadable repository (exit 11). Each should assert one stderr line, no report written, and the repository unchanged. The partial-clone "nothing fetched" case is unproven. The AC-14 fidelity run doesn't assert that the repository is unchanged.
- **Suggested:** add `check()` cases for each stop (shallow and partial clones made locally with `file://`), and take a `snapshotRepoState` before and after the AC-14 run.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-05, verbatim`

### F-07 [stage-1] AC-07 traceability: only T3 claims it, and the end-to-end check doesn't assert the reason
- **Where:** `src/pipeline/preflight.ts:45-49` (T13), `test/integration/safety/safety.test.ts:77-79` (T21), `docs/features/lines-code-counter/tasks.json` T13/T21 `acs`. **AC:** AC-07.
- **Problem:** the behaviour is correct, but T13 and T21 don't list AC-07, and the CLI regex stops at "is not accepted", so the "and why" part is unproven end to end.
- **Suggested:** add AC-07 to T13's and T21's `acs` (in tasks.json and tasks/), and extend the regex to `…is not accepted: re-including files with a leading ! is not supported\n$`.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-07, verbatim`

### F-08 [stage-1] The minimum git version (2.45.0) is not recorded in the contract
- **Where:** `src/git/version.ts:10` against `contracts/cli.md:158` and sad.md §2; api-sync-report.md:168. **AC:** n/a (US-08 flow, GIT_TOO_OLD).
- **Problem:** cli.md §6 still says "fixed at implement", and sad.md names no version.
- **Suggested:** record `2.45.0`, with the reason (`--no-lazy-fetch`), in the GIT_TOO_OLD row of cli.md §6 and in sad.md §2.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-08, verbatim`
