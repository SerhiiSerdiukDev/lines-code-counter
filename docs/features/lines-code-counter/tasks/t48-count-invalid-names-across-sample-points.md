---
id: T48
title: "Count non-UTF-8 names skipped at any sample point, not only at HEAD"
layer: "app"
deps: []
blocks: ["T55"]
acs: ["AC-05"]
files_hint: ["src/pipeline/run.ts", "src/report/tables.ts", "test/unit/pipeline/run.test.ts", "test/unit/report/tables.test.ts", "test/integration/cli.run.test.ts", "docs/features/lines-code-counter/contracts/cli.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06-2"
findings: ["H-05"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T48 — Count non-UTF-8 names skipped at any sample point, not only at HEAD

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-06 second pass (H-05), verdict Fix now.

## Definition of Done

invalidNamesSkipped counts distinct invalid names skipped at any sample point; the report sentence says so; an end-to-end test with a non-UTF-8 file that exists only in the past shows the notice; cli.md §9.4 (and sad.md / data-model.md where the field is described) match.

## Findings (verbatim)

### H-05 [stage-1] The skipped-name count covers only the checked-out commit, so a historical-only non-UTF-8 name is never disclosed
- **Where:** `src/pipeline/run.ts:137` (count overwritten per point), `src/report/tables.ts:70-79`; spec.md:156 against `contracts/cli.md:280`. **AC:** AC-05.
- **Problem:** `invalidNamesSkipped` holds only the HEAD count. Reproduced: `caf\xe9.txt` (3 lines) added in 2024-02 and removed in 2024-03. The 2024-02 point silently drops 3 lines, and the report has no skipped-name notice at all.
- **Suggested:** count distinct invalid names skipped at any sample point, and say so in the sentence. Update cli.md §9.4 (and sad.md / data-model.md where the field is described), and add an end-to-end test with a non-UTF-8 file that exists only in the past.
- **Verdict:** **Fix now: count across all sample points (owner decision).**

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-05, verbatim`
