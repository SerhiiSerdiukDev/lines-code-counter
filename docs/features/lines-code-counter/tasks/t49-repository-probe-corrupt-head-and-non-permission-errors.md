---
id: T49
title: "Tell a corrupt HEAD from an unborn one, and report only EACCES/EPERM as permission denied in the location probe"
layer: "infra"
deps: ["T47"]
blocks: ["T50", "T55"]
acs: ["AC-17", "AC-19"]
files_hint: ["src/git/repo.ts", "test/integration/git/repo.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06-2"
findings: ["H-06", "H-08"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T49 — Tell a corrupt HEAD from an unborn one, and report only EACCES/EPERM as permission denied in the location probe

## Place in the sequence

- **Blocked by:** T47 · **Source:** review 2026-12-06 second pass (H-06, H-08), verdict Fix now.

## Definition of Done

A HEAD whose commit object is missing gives the "git could not read it" reason, and "no commits" only when HEAD is unborn; a .git file pointing at a regular file gives NOT_A_CLONE (exit 8), not PERMISSION_DENIED; integration tests cover both.

## Findings (verbatim)

### H-06 [stage-1] A HEAD whose commit object is missing is reported as "the repository has no commits"
- **Where:** `src/git/repo.ts:145-146`. **AC:** AC-17 (say why).
- **Problem:** `rev-parse --verify --quiet HEAD^{commit}` fails for both an unborn and a corrupt HEAD. Reproduced: with the HEAD commit's loose object deleted, lcc says `… is not an analysable clone: the repository has no commits`, exit 8.
- **Suggested:** report "no commits" only when HEAD is unborn (`rev-parse --verify --quiet HEAD` also fails), and otherwise use the existing `git could not read it: …` reason. Add an integration test with the HEAD object deleted.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-06, verbatim`

### H-08 [stage-2] The location probe reports non-permission errors as "permission denied"
- **Where:** `src/git/repo.ts:53-57`, `:89-93` (`lockedPath`). **AC:** AC-17, AC-19 (cli.md §7, exit 8 against 11).
- **Problem:** every non-ENOENT error counts as locked, including ENOTDIR and EACCES from `X_OK` on a regular file. Reproduced: a `.git` file saying `gitdir: notadir`, with `notadir` a readable regular file. git says "not a git repository"; lcc says `cannot read ".../notadir": permission denied`, exit 11 (it was NOT_A_CLONE, exit 8, before e5da0f8).
- **Suggested:** report only EACCES/EPERM, and `stat` first so that a part that is not a folder where one is expected falls through to the not-a-clone path. Add a test.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-08, verbatim`
