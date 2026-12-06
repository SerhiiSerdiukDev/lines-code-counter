---
id: T47
title: "Keep the repository-local binary keys in the shadow config, and hold the shadow per run instead of in a module cache"
layer: "infra"
deps: ["T46"]
blocks: ["T49", "T55"]
acs: ["AC-05", "AC-21"]
files_hint: ["src/git/binary.ts", "src/cli/main.ts", "test/integration/git/binary.test.ts", "docs/features/lines-code-counter/sad.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06-2"
findings: ["H-03", "H-15"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T47 — Keep the repository-local binary keys in the shadow config, and hold the shadow per run instead of in a module cache

## Place in the sequence

- **Blocked by:** T46 · **Source:** review 2026-12-06 second pass (H-03, H-15), verdict Fix now.

## Definition of Done

A local core.bigFileThreshold and a local diff.<driver>.binary used by a committed diff=<driver> attribute mark files binary again, while .git/info/attributes and a local core.attributesFile stay shut out, proven by integration tests; binary.ts holds no module-level cache, the shadow is created per run, removed by cleanup and takes commonDir from the preflight result.

## Findings (verbatim)

### H-03 [stage-1] The throwaway git directory drops all repository-local configuration from the binary check, not only the attribute sources (G-06 side effect)
- **Where:** `src/git/binary.ts:28-48`, `:108`, against `sad.md:561` ("local configuration still applies … with two exceptions"). **AC:** AC-05, AC-21. Two reviewers found this independently.
- **Problem:** the shadow `config` holds only the format keys. A local `core.bigFileThreshold`, or a local `diff.<driver>.binary` used by a committed `diff=<driver>` attribute, no longer marks files binary. Before the G-06 fix both did, and `git diff --numstat` in the repository still does. Reproduced: with `core.bigFileThreshold=1k` and `diff.dat.binary=true`, lcc counts `big.ts` (2001 lines) and `f.dat`.
- **Suggested:** copy `core.bigFileThreshold` and every `diff.*.binary` from the repository's local configuration into the shadow config, so only `.git/info/attributes` and a local `core.attributesFile` are shut out. Add a test for both keys.
- **Verdict:** **Fix now: copy the binary-relevant keys into the shadow config (owner decision).**

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-03, verbatim`

### H-15 [stage-2] A process-wide cache in binary.ts outlives the run's temp folder and repeats probe work
- **Where:** `src/git/binary.ts:22`, `:33`. **AC:** n/a (CLAUDE.md "no global singletons").
- **Problem:** `shadows` is a module-level Map keyed by temp-folder path. Its entries are never removed after `removeEmptyWorkTree`, so in-process callers keep stale promises pointing at deleted folders. It also re-runs `rev-parse --git-common-dir --show-object-format` although `RepositoryInfo.commonDir` already holds the common dir.
- **Suggested:** create the shadow lazily in `src/cli/main.ts` next to `emptyDir()` (cleanup already removes it), or pass a per-run memo, and take `commonDir` from the preflight result.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-15, verbatim`
