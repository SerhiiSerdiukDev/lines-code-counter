---
id: T38
title: "Pin every configured ignore-revs file, resolve a committed symlink, and settle the pinning before the walk"
layer: "infra"
deps: ["T37"]
blocks: ["T39", "T43", "T45"]
acs: ["AC-21"]
files_hint: ["src/git/ignoreRevs.ts", "src/cli/main.ts", "test/integration/git/ignoreRevs.test.ts", "test/integration/cli.run.test.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06"
findings: ["G-02", "G-05"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T38 — Pin every configured ignore-revs file, resolve a committed symlink, and settle the pinning before the walk

## Place in the sequence

- **Blocked by:** T37 · **Source:** review 2026-12-06 (G-02, G-05), verdict Fix now.

## Definition of Done

config --get-all with empty-value reset is honoured and each committed copy is pinned in order; a .git-blame-ignore-revs symlink resolves inside HEAD; ignoreRevsArgs is awaited before runAnalysis and its failure is one lcc: line with exit 12 naming HEAD's month and SHA; no folder is created after cleanup; a private TMPDIR is empty after success, failure and an ignore-revs run.

## Findings (verbatim)

### G-02 [stage-1] The pinned ignore-revs list keeps only the last `blame.ignoreRevsFile`, and a committed symlink makes every blame fail (F-10 partial)
- **Where:** `src/git/ignoreRevs.ts:24` (`config --get`), `:32-33`. **AC:** spec §1 (the repository's own ignore-revs setting still applies), §6 attribution NFR, AC-21, cli.md §8.
- **Problem:** git lets the key be set more than once, and an empty value resets the list. `--get` returns only the last value. Reproduced: a revision listed in the first file is attributed again, and lcc disagrees with `git blame`. A `.git-blame-ignore-revs` committed as a symlink resolves to a blob of type `blob` holding the link target, so every blame fails with `fatal: invalid object name`, exit 12.
- **Suggested:** use `config --get-all`, keep only the values after the last empty one, pin each committed copy in order, and pass one `--ignore-revs-file=` per copy after the clearing flag. Read the entry mode with `ls-tree`, and resolve a `120000` link inside HEAD's tree. Add tests for the multi-value case and the symlink case.
- **Verdict:** **Fix now** (resolve the symlink inside HEAD).

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-02, verbatim`

### G-05 [stage-2] The ignore-revs pinning is never awaited up front: an unhandled rejection crashes lcc, and temp folders leak (F-10 regression)
- **Where:** `src/cli/main.ts:107` (started, first awaited inside a blame at `:110`), `:66-74` (`cleanup` resets `pinFolder`), `src/git/ignoreRevs.ts:35`. **AC:** AC-21, cli.md §8 (temp folders removed on success, failure and interrupt), CLAUDE.md (one `lcc:` line, mapped exit code).
- **Problem:** if `ignoreRevsArgs` rejects before any blame awaits it, Node's default `unhandledRejection=throw` kills the process with a `GitFailedError` stack trace, exit 1 instead of 12, and `finally { cleanup() }` never runs, so `lcc-empty-*` is left behind. Reproduced with the ignore-revs blob object deleted. Separately, when `runAnalysis` fails early, a late `pinDir()` call after `cleanup()` creates a fresh folder that is never removed (reproduced: 5 failing runs left 5 `lcc-empty-*/ignore-revs` folders). Even when handled, the message lacks the contract's `at <month> (<sha>)`. `test/integration/cli.run.test.ts:89-93` checks the shared tmpdir on the success path only.
- **Suggested:** `await ignoreRevsArgs(...)` inside the `try` before `runAnalysis`, and wrap its `GitFailedError` with HEAD's month and SHA, as F-15 does. Make `pinDir()` refuse to create a folder after cleanup has run. Run the CLI with a private `TMPDIR`, and assert it is empty after success, after a failure, and with ignore-revs configured.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-05, verbatim`
