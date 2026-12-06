---
id: T36
title: "Map ENOTDIR and ELOOP thrown synchronously by spawn to GIT_MISSING"
layer: "infra"
deps: ["T35"]
blocks: ["T37", "T45"]
acs: ["AC-20"]
files_hint: ["src/git/run.ts", "test/integration/git/run.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06"
findings: ["G-03"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T36 — Map ENOTDIR and ELOOP thrown synchronously by spawn to GIT_MISSING

## Place in the sequence

- **Blocked by:** T35 · **Source:** review 2026-12-06 (G-03), verdict Fix now.

## Definition of Done

PATH set to a regular file and a self-referencing git symlink each give the GIT_MISSING line and exit 6, proven by integration tests; both spawn calls catch synchronous throws.

## Findings (verbatim)

### G-03 [stage-1] ENOTDIR and ELOOP from `spawn` still end as an internal error (F-04 partial)
- **Where:** `src/git/run.ts:93`, `:177` (the `spawn(...)` calls), with the mapping only in `child.on('error')` at `:108-110`, `:184-186`. **AC:** AC-20, cli.md §6 row 6.
- **Problem:** Node throws ENOTDIR and ELOOP synchronously from `spawn()`, inside the Promise executor, so `spawnError` never sees them. Reproduced: `PATH=<a regular file>` gives `lcc: internal error: spawn ENOTDIR`, exit 1, and a self-referencing `git` symlink gives `spawn ELOOP`, exit 1. Only EACCES is tested (`test/integration/git/run.test.ts:55`).
- **Suggested:** wrap both `spawn` calls in `try { … } catch (err) { reject(spawnError(err)); return; }`. Add ENOTDIR and ELOOP integration tests.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-03, verbatim`
