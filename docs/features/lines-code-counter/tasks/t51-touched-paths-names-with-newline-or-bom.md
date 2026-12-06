---
id: T51
title: "Prove touchedPaths keeps names that start with a newline or a byte-order mark"
layer: "tests"
deps: []
blocks: ["T55"]
acs: ["AC-04"]
files_hint: ["test/integration/git/history.test.ts", "test/helpers/fixtures.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06-2"
findings: ["H-14"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T51 — Prove touchedPaths keeps names that start with a newline or a byte-order mark

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-06 second pass (H-14), verdict Fix now.

## Definition of Done

A touchedPaths integration test asserts exact set membership for names starting with \n and U+FEFF, and fails when the old leading-newline strip is put back.

## Findings (verbatim)

### H-14 [stage-2] The `touched.ts` fix for names starting with a newline has no test that fails without it
- **Where:** `src/git/touched.ts:30`; `test/integration/git/history.test.ts:101`; `test/helpers/fixtures.ts` (`NEWLINE_NAME`). **AC:** AC-04 (fidelity), G-01.
- **Problem:** in the fidelity fixture the newline-named file's blob changes between points, so the blob-compare fallback (`src/pipeline/run.ts:170`) re-blames it anyway. Putting back `.replace(/^\n+/, '')` keeps every test green. Only a change-and-revert within one interval (same blob, new last author) depends on `touched`, and nothing tests that.
- **Suggested:** add a `touchedPaths` integration test with names starting with `\n` and with U+FEFF, asserting exact set membership. Optionally add an A→B→A fidelity step for `NEWLINE_NAME` within one sample interval.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-14, verbatim`
