---
id: T29
title: "Tell an unreadable repository and dubious ownership apart from \"not a git repository\""
layer: "infra"
deps: ["T28"]
blocks: []
acs: ["AC-19", "AC-17"]
files_hint: ["src/git/repo.ts", "test/integration/git/repo.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-05"
findings: ["F-11"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T29 — Tell an unreadable repository and dubious ownership apart from "not a git repository"

## Place in the sequence

- **Blocked by:** T28 · **Source:** review 2026-12-05 (F-11), verdict Fix now.

## Definition of Done

"Permission denied" from git → PERMISSION_DENIED naming the path; "dubious ownership" → NOT_A_CLONE with a safe.directory pointer; anything else → NOT_A_CLONE with git's first stderr line; integration tests cover the first two.

## Findings (verbatim)

### F-11 [stage-1] The repository probe reports every git failure as "not inside a git repository"
- **Where:** `src/git/repo.ts:57-61`, `:66-72`. **AC:** AC-19, AC-17.
- **Problem:** an unreadable `.git` (chmod 000) gives exit 8 "not an analysable clone" instead of PERMISSION_DENIED (exit 11) naming the location. git's "detected dubious ownership" error gets the same wrong label, and the isolated environment hides the user's global `safe.directory`, so it is more likely here.
- **Suggested:** branch on `GitFailedError.detail`. "Permission denied" → PERMISSION_DENIED with the path. "dubious ownership" → NOT_A_CLONE with an explanation and a pointer to `safe.directory`. Anything else → NOT_A_CLONE including git's first stderr line. Add integration tests for the first two.
- **Verdict:** **Fix now** (raised to blocking).

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-11, verbatim`
