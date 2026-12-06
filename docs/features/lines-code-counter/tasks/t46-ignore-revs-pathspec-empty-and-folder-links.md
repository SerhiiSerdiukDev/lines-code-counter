---
id: T46
title: "Read ignore-revs paths literally, skip empty values as git does, and follow a symlink at every path part"
layer: "infra"
deps: []
blocks: ["T47", "T55"]
acs: ["AC-21"]
files_hint: ["src/git/ignoreRevs.ts", "test/integration/git/ignoreRevs.test.ts", "docs/features/lines-code-counter/contracts/cli.md", "docs/features/lines-code-counter/test-plan.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06-2"
findings: ["H-01", "H-02", "H-04"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T46 — Read ignore-revs paths literally, skip empty values as git does, and follow a symlink at every path part

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-06 second pass (H-01, H-02, H-04), verdict Fix now.

## Definition of Done

A blame.ignoreRevsFile value with pathspec magic or a leading :(optional) is honoured as git does (no exit 12); an empty config value is skipped and every non-empty value is pinned; a committed folder symlink in any path part is followed within MAX_LINKS, absolute and escaping targets still refused; integration tests prove each case against git blame; cli.md §8 and the test-plan AC-21 row describe the real behaviour.

## Findings (verbatim)

### H-01 [stage-1] A `blame.ignoreRevsFile` value with pathspec magic stops the run with exit 12 (G-02 regression)
- **Where:** `src/git/ignoreRevs.ts:36` (value read at `:74`). **AC:** AC-21, cli.md §8 ("every value … counts, as git counts them … a missing or uncommitted copy is ignored").
- **Problem:** the configured name reaches `ls-tree … -- <path>` as a pathspec. Reproduced: `git config blame.ignoreRevsFile ':(optional)ci/revs-two'` gives `lcc: git ls-tree failed at 2026-12 (3e47be6435d2): fatal: Invalid pathspec magic 'optional' …`, exit 12, while `git blame` honours the file. Before 672e7ca the `rev-parse <sha>:<path>` lookup simply found nothing.
- **Suggested:** run `git --literal-pathspecs ls-tree …`, and strip a leading `:(optional)` the way git does for pathname config values. Add tests for both.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-01, verbatim`

### H-02 [stage-1] An empty `blame.ignoreRevsFile` value resets the list in lcc but not in git (G-02 partial)
- **Where:** `src/git/ignoreRevs.ts:24-30` (`values.lastIndexOf('')`), `test/integration/git/ignoreRevs.test.ts:138`, `contracts/cli.md:193`, `test-plan.md:106`. **AC:** AC-21, spec §6 attribution NFR. Two reviewers found this independently.
- **Problem:** git 2.54 keeps config values in a sorted, de-duplicated list, so `""` sorts first and resets nothing. Only an empty `--ignore-revs-file=` on the command line resets. Reproduced with `[ci/revs-two, ""]`: `git blame` still ignores revs-two, while lcc attributes it (a.ts: A 1, B 1, C 1 against git's A 2, C 1). The contract and the test describe git's documentation, not its behaviour.
- **Suggested:** skip empty values and pin every non-empty one. Fix cli.md §8, the test-plan AC-21 row and the test (expect both files applied).
- **Verdict:** **Fix now: match git's real behaviour (owner decision).**

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-02, verbatim`

### H-04 [stage-1] A symlink in a folder part of the ignore-revs path is not followed
- **Where:** `src/git/ignoreRevs.ts:34-44` (`ls-tree -- <full path>`), `:54-62`. **AC:** AC-21, cli.md:193 ("a committed symlink is followed inside that commit's tree").
- **Problem:** `committedBlob` follows a link only as the last path part. Reproduced: committed `cidir -> ci` and `blame.ignoreRevsFile=cidir/revs-two`. `git blame` ignores r1 (A 2, C 1); lcc skips the file without a message (A 1, B 1, C 1).
- **Suggested:** resolve the path one part at a time through `ls-tree`, following `120000` entries at each step within the same `MAX_LINKS` budget, and refusing absolute and escaping targets as today. Add a test.
- **Verdict:** **Fix now: follow links at every path part (owner decision).**

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-04, verbatim`
