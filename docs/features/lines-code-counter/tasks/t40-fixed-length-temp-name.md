---
id: T40
title: "Write the report through a fixed-length temp name and map ENAMETOOLONG, EDQUOT and EFBIG"
layer: "infra"
deps: []
blocks: ["T45"]
acs: ["AC-02b"]
files_hint: ["src/report/output.ts", "test/integration/report/output.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06"
findings: ["G-08"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T40 — Write the report through a fixed-length temp name and map ENAMETOOLONG, EDQUOT and EFBIG

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-06 (G-08), verdict Fix now.

## Definition of Done

A 240-byte target name writes the report; the temp name is .lcc-<16 hex>.tmp in the target folder; ENAMETOOLONG, EDQUOT and EFBIG map to PERMISSION_DENIED cannot write.

## Findings (verbatim)

### G-08 [stage-2] A long but valid report name fails as an internal error (F-19 regression)
- **Where:** `src/report/output.ts:60` (temp name), `:42-51` (`writeError`). **AC:** AC-02b, AC-01 (edge), cli.md §6 and §8 "Atomic replace".
- **Problem:** the temp name `.<basename>.<16 hex>.tmp` is 22 bytes longer than the target, so a legal name of 234–255 bytes goes past NAME_MAX. Reproduced: `-o <dir>/<240×r>.html` gives `lcc: internal error: ENAMETOOLONG …`, exit 1. The default name `<repo-name>-lcc.html` hits this when the repository folder name is 225 characters or more. EDQUOT and EFBIG are also unmapped. Two reviewers found this independently.
- **Suggested:** use a fixed-length temp name in the same folder (`.lcc-<16 hex>.tmp`). Map ENAMETOOLONG, EDQUOT and EFBIG to PERMISSION_DENIED `cannot write …`. Add a test with a 240-byte target name.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-08, verbatim`
