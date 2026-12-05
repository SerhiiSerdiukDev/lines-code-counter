---
id: T28
title: "Shut out personal and system git attributes, and read blame's ignore-revs list from committed history only"
layer: "infra"
deps: ["T27"]
blocks: []
acs: ["AC-21", "AC-01"]
files_hint: ["src/git/run.ts", "src/git/blame.ts", "src/git/ignoreRevs.ts", "src/git/index.ts", "src/pipeline/ports.ts", "src/pipeline/run.ts", "src/cli/main.ts", "test/helpers/fixtures.ts", "test/integration/fidelity/fidelity.test.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-05"
findings: ["F-09", "F-10"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T28 — Shut out personal and system git attributes, and read blame's ignore-revs list from committed history only

## Place in the sequence

- **Blocked by:** T27 · **Source:** review 2026-12-05 (F-09, F-10), verdict Fix now.

## Definition of Done

isolatedEnv sets XDG_CONFIG_HOME to an empty folder and GIT_ATTR_NOSYSTEM=1; blame clears the ignore-revs list and uses only HEAD's committed copy of blame.ignoreRevsFile (from repository config); hostile XDG attributes, a dirty and a missing ignore-revs file each give a byte-identical report.

## Findings (verbatim)

### F-09 [stage-1] Personal and machine-wide git attributes still change the figures
- **Where:** `src/git/run.ts:36-49` (`isolatedEnv`), `test/helpers/fixtures.ts:125-139`. **AC:** spec §1 ("personal or machine-wide settings never change the figures"), AC-21, the attribution NFR in §6, sad §8 Determinism.
- **Problem:** git still reads `$XDG_CONFIG_HOME/git/attributes` (falling back to `~/.config/git/attributes`) and the system `gitattributes`, because `GIT_ATTR_NOSYSTEM` is not set. Probe: a personal `*.txt binary` dropped every `.txt` line. The hostile-config test only sets `core.attributesFile`.
- **Suggested:** in `isolatedEnv`, set `XDG_CONFIG_HOME` to an empty directory and `GIT_ATTR_NOSYSTEM=1`. Extend the hostile fixture to write `<XDG>/git/attributes` and assert the report is byte-identical.
- **Verdict:** **Fix now** (raised from stage 2 to blocking because it breaks a spec §1 promise).

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-09, verbatim`

### F-10 [stage-1] `blame.ignoreRevsFile` is read from the working folder, not from committed history
- **Where:** `src/git/blame.ts:12`. **AC:** AC-21 ("committed history only"), AC-01.
- **Problem:** if the configured file is missing from the checkout, blame fails (exit 12). An uncommitted edit to it changes the figures. `.mailmap` and `.gitattributes` are pinned to committed content; this file is not.
- **Suggested:** read `git config --get blame.ignoreRevsFile` and extract `HEAD:<path>` into the run's temp folder. Pass `--ignore-revs-file=` (clears the list) then `--ignore-revs-file=<pinned copy>`, or only the clearing flag when HEAD has no such file. Add tests with a dirty file and a missing file.
- **Verdict:** **Fix now**, pinning the committed copy (raised to blocking).

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-10, verbatim`
