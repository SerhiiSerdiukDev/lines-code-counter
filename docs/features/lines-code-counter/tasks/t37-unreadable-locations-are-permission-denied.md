---
id: T37
title: "Report a repository folder that cannot be entered and an unreadable HEAD, objects or refs as PERMISSION_DENIED"
layer: "infra"
deps: ["T36"]
blocks: ["T38", "T45"]
acs: ["AC-19", "AC-20"]
files_hint: ["src/git/repo.ts", "src/git/run.ts", "test/integration/git/repo.test.ts", "test/integration/safety/safety.test.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06"
findings: ["G-04", "G-07"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T37 — Report a repository folder that cannot be entered and an unreadable HEAD, objects or refs as PERMISSION_DENIED

## Place in the sequence

- **Blocked by:** T36 · **Source:** review 2026-12-06 (G-04, G-07), verdict Fix now.

## Definition of Done

A 0644 clone folder, and chmod 000 on .git/HEAD, .git/objects or .git/refs, each give PERMISSION_DENIED (exit 11) naming the location, on the adapter and the built CLI (skipped as root); spawnError maps to GIT_MISSING only when the cwd is an accessible folder.

## Findings (verbatim)

### G-04 [stage-1] A repository folder that can be listed but not entered is reported as "git was not found on PATH"
- **Where:** `src/git/run.ts:70-74` (`spawnError`), `src/git/repo.ts:94-98` (probe checks `readdir` only). **AC:** AC-19 (name the location that cannot be read), AC-20.
- **Problem:** Node reports a `cwd` it cannot enter, or one that no longer exists, with the same `EACCES` / `ENOENT` and `path: 'git'` as a missing binary. Reproduced: `chmod 0644 <clone>` gives `lcc: git was not found on PATH; …`, exit 6, instead of PERMISSION_DENIED (exit 11) naming the folder.
- **Suggested:** in `probeRepository`, check `access(path, R_OK | X_OK)` and raise PERMISSION_DENIED. In `spawnError`, map to GIT_MISSING only when `opts.cwd` is an accessible folder, and otherwise raise an error that names the cwd. Add a 0644-folder integration test (skipped when running as root).
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-04, verbatim`

### G-07 [stage-2] An unreadable `.git/objects` or `.git/HEAD` is still reported as "not inside a git repository"
- **Where:** `src/git/repo.ts:56-73` (`unreadableGitDir` checks only the `.git` entry), `:48`. **AC:** AC-19. This is adjacent to F-11.
- **Problem:** reproduced: `chmod 000 .git/objects` or `chmod 000 .git/HEAD` gives `… is not an analysable clone: it is not inside a git repository`, exit 8, instead of PERMISSION_DENIED (exit 11) naming the location.
- **Suggested:** once `.git` is found, also check read and search access on `HEAD`, `objects/` and `refs/` (and in the common dir for a gitfile), and report the first unreadable one as PERMISSION_DENIED. Add integration tests (skipped when running as root).
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-07, verbatim`
