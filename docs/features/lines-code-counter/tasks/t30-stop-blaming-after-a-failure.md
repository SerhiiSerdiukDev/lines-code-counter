---
id: T30
title: "Stop taking blame work and reporting progress once one blame has failed"
layer: "app"
deps: ["T28"]
blocks: []
acs: []
files_hint: ["src/pipeline/run.ts", "test/unit/pipeline/run.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-05"
findings: ["F-13"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T30 — Stop taking blame work and reporting progress once one blame has failed

## Place in the sequence

- **Blocked by:** T28 · **Source:** review 2026-12-05 (F-13), verdict Fix now.

## Definition of Done

After a rejected blame no new blame starts and no progress event is emitted; a unit test with a failing fake proves it.

## Findings (verbatim)

### F-13 [stage-2] After a blame fails, the pool keeps blaming every remaining path and prints more stderr lines after the error
- **Where:** `src/pipeline/run.ts:40-51`, `:150-158`. **AC:** n/a (sad §6 flow 2 "one error line"; CLAUDE.md, one `lcc:` line).
- **Problem:** `mapLimit` workers keep taking items after `Promise.all` rejects, and progress keeps reporting. Probe: 35 more blames ran, two progress lines appeared after the error, and the exit came about 18 s late.
- **Suggested:** add a shared `failed` flag so workers stop taking items, make `progress.report` a no-op once `runAnalysis` exits, and optionally kill running blames with an `AbortSignal`. Add a unit test showing that a rejected blame stops new work.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-13, verbatim`
