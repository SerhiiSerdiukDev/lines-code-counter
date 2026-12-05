---
id: T24
title: "Exclude and count paths whose names are not valid UTF-8, and show the count in the report"
layer: "infra"
deps: ["T23"]
blocks: []
acs: ["AC-01", "AC-05"]
files_hint: ["src/git/run.ts", "src/git/tree.ts", "src/git/touched.ts", "src/git/binary.ts", "src/pipeline/run.ts", "src/pipeline/ports.ts", "src/analysis/reportModel.ts", "src/report/tables.ts", "docs/features/lines-code-counter/spec.md", "docs/features/lines-code-counter/contracts/cli.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-05"
findings: ["F-12"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T24 — Exclude and count paths whose names are not valid UTF-8, and show the count in the report

## Place in the sequence

- **Blocked by:** T23 · **Source:** review 2026-12-05 (F-12), verdict Fix now.

## Definition of Done

Records are decoded strictly; a non-UTF-8 path never reaches blame, is excluded from counting and the report says "N files skipped: their names are not valid UTF-8" beside the binary count; spec AC-05 and contracts/cli.md §9.4 name the notice; a Latin-1 file-name fixture runs end to end with exit 0.

## Findings (verbatim)

### F-12 [stage-2] One non-UTF-8 path anywhere in history aborts the run with a misleading error
- **Where:** `src/git/run.ts:101`, `src/git/tree.ts:13-17`, `src/git/blame.ts:12`. **AC:** AC-01.
- **Problem:** `ls-tree -z` output is decoded as lossy UTF-8, so `caf\351.txt` becomes `caf�.txt` and blame fails (exit 12). Two different invalid names can also collapse to the same key.
- **Verdict:** **Fix now: exclude and count (owner decision).** Decode records strictly (`TextDecoder('utf-8', { fatal: true })` over Buffers). Exclude any path that is not valid UTF-8 from counting, and show "N files skipped: their names are not valid UTF-8" in the report next to the binary count. Record the new notice in contracts/cli.md (the report section) and in spec §5 AC-05's exclusions. Test it with a fixture that has a Latin-1 file name.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-12, verbatim`
