---
id: T31
title: "Keep a replaced report's permissions, create new ones private, and make the temp-file write safe"
layer: "infra"
deps: []
blocks: []
acs: ["AC-02", "AC-02b"]
files_hint: ["src/report/output.ts", "test/integration/report/output.test.ts", "docs/features/lines-code-counter/contracts/cli.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-05"
findings: ["F-16", "F-19", "F-20"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T31 — Keep a replaced report's permissions, create new ones private, and make the temp-file write safe

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-05 (F-16, F-19, F-20), verdict Fix now.

## Definition of Done

A replaced report keeps its mode, a new one is 0600 (cli.md §8 says so); the temp name is random, EEXIST retries, only a temp this call created is removed; ENOSPC/EISDIR map to "cannot write"; tests cover both modes, a folder at the target (rename fails, no temp left) and removePendingTemps during a write.

## Findings (verbatim)

### F-16 [stage-2] Replacing a report makes a private report world-readable
- **Where:** `src/report/output.ts:79` (`mode: 0o644`). **AC:** AC-02, spec §6.1 (names and emails are internal data).
- **Problem:** a report set to 0600 comes back as `-rw-r--r--` after a re-run.
- **Verdict:** **Fix now: keep the existing mode, create new reports as 0600 (owner decision).** If the target exists, copy its permission bits onto the temp file before `rename`; create new reports as 0600. Record the default in contracts/cli.md §8 (output file). Add integration tests for both cases.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-16, verbatim`

### F-19 [stage-2] writeAtomic can delete a temp file it did not create, and some write errors come out as internal errors
- **Where:** `src/report/output.ts:72`, `:79`, `:84`, `:90`. **AC:** AC-02b, contracts/cli.md §6/§8.
- **Problem:** the temp name `.<name>.<pid>.tmp` is predictable. An existing file with that name gives EEXIST, and the `catch` then unlinks it; the run exits 1. ENOSPC and EISDIR bypass AppError. Reproduced.
- **Suggested:** use a random suffix and retry on EEXIST, unlink only if this call created the temp, and map ENOSPC and EISDIR to a `cannot write …` AppError.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-19, verbatim`

### F-20 [stage-2] The interrupt-cleanup test proves nothing, and the rename-failure branch is untested
- **Where:** `test/integration/report/output.test.ts:37-56`. **AC:** AC-02b, cli.md §8 («removed … on interrupt»).
- **Problem:** `removePendingTemps()` is called while nothing is pending. The 0555-folder case fails before any temp exists, so cleanup after a rename failure never runs in tests.
- **Suggested:** add a test where the target is a non-empty folder (the write succeeds, the rename fails with EISDIR, no `.tmp` is left). Add another that calls `removePendingTemps()` while a write is in progress.
- **Verdict:** **Fix now**: pair it with F-19.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-20, verbatim`
