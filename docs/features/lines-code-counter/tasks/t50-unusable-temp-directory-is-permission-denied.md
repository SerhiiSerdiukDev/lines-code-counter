---
id: T50
title: "Map a temp folder that cannot be created to PERMISSION_DENIED (exit 11)"
layer: "infra"
deps: ["T49"]
blocks: ["T52", "T55"]
acs: []
files_hint: ["src/git/tempDir.ts", "src/cli/main.ts", "test/integration/cli.run.test.ts", "docs/features/lines-code-counter/contracts/cli.md"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06-2"
findings: ["H-07"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T50 — Map a temp folder that cannot be created to PERMISSION_DENIED (exit 11)

## Place in the sequence

- **Blocked by:** T49 · **Source:** review 2026-12-06 second pass (H-07), verdict Fix now.

## Definition of Done

TMPDIR pointing at a missing or unwritable folder gives one lcc: cannot write "<tmpdir>": <reason> line and exit 11 on the built CLI; cli.md §6 row 11 lists it.

## Findings (verbatim)

### H-07 [stage-1] An unusable OS temp directory ends as an internal error mid-run
- **Where:** `src/git/tempDir.ts:10-12`, `src/cli/main.ts:68-72`. **AC:** n/a (US-08 environment stop; cli.md §6, §8).
- **Problem:** `TMPDIR=/nonexistent-lcc lcc -o out/t.html repo` prints `lcc: internal error: ENOENT: … mkdtemp '/nonexistent-lcc/lcc-empty-XXXXXX'`, exit 1, after preflight passed. cli.md §8 makes temp folders part of every run, but §6 maps no error to creating them.
- **Suggested:** map a `mkdtemp` failure to PERMISSION_DENIED (`cannot write "<tmpdir>": <reason>`, exit 11), add it to cli.md §6 row 11, and add a built-CLI test.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-07, verbatim`
