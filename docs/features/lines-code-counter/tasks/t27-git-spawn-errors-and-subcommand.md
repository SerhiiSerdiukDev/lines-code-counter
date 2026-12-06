---
id: T27
title: "Map a git that cannot be started to GIT_MISSING and name the right subcommand in GIT_FAILED"
layer: "infra"
deps: []
blocks: []
acs: ["AC-20"]
files_hint: ["src/git/run.ts", "src/git/index.ts", "src/pipeline/run.ts", "test/integration/git/run.test.ts", "test/integration/cli.run.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-05"
findings: ["F-04", "F-15"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T27 — Map a git that cannot be started to GIT_MISSING and name the right subcommand in GIT_FAILED

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-05 (F-04, F-15), verdict Fix now.

## Definition of Done

EACCES/ENOTDIR/ELOOP on spawn → GIT_MISSING (exit 6), proven with a chmod-644 git on PATH; subcommandOf skips the values of -c/-C so the identity pass reports "git log"; the identity pass failure names its sample context.

## Findings (verbatim)

### F-04 [stage-1] A `git` on PATH that cannot be started exits 1 (internal error) instead of GIT_MISSING (exit 6)
- **Where:** `src/git/run.ts:84-86`, `:144-146`. **AC:** AC-20, cli.md §6 row 6.
- **Problem:** only spawn `ENOENT` is mapped. A non-executable `git` gives `lcc: internal error: spawn git EACCES`, exit 1. Reproduced.
- **Suggested:** map `EACCES`, `ENOTDIR` and `ELOOP` to `gitMissing()`, and add an integration test with a `git` on PATH set to chmod 644.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-04, verbatim`

### F-15 [stage-2] The GIT_FAILED message names the wrong git subcommand for the identity pass
- **Where:** `src/git/run.ts:58-60` with `src/git/identities.ts:24,30`. **AC:** n/a (contracts/cli.md §6 message).
- **Problem:** `subcommandOf(['-c','mailmap.blob=<sha>','log',…])` returns the config value, which gives `lcc: git mailmap.blob=<sha> failed`. The call is also not wrapped in `atPoint`.
- **Suggested:** skip the value after `-c` and `-C`, and add a unit test with the identity-pass argument shape.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-15, verbatim`
