---
id: T43
title: "Close the end-to-end proof gaps for AC-02c, AC-13, AC-14, AC-15 and AC-17, and fix the AC claims"
layer: "tests"
deps: ["T38"]
blocks: ["T44", "T45"]
acs: ["AC-02c", "AC-13", "AC-14", "AC-15", "AC-17"]
files_hint: ["test/helpers/fixtures.ts", "test/integration/fidelity/fidelity.test.ts", "test/integration/safety/safety.test.ts", "test/integration/cli.run.test.ts", "docs/features/lines-code-counter/tasks.json", "docs/features/lines-code-counter/tasks/"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06"
findings: ["G-13", "G-14", "G-15", "G-16", "G-17"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T43 — Close the end-to-end proof gaps for AC-02c, AC-13, AC-14, AC-15 and AC-17, and fix the AC claims

## Place in the sequence

- **Blocked by:** T38 · **Source:** review 2026-12-06 (G-13, G-14, G-15, G-16, G-17), verdict Fix now.

## Definition of Done

The alias name is unique and asserted in the author row and series label; a built-CLI run with no -c folds a-old@ into a@; the AC-15 stop asserts both people; the AC-02c stop asserts no default report and an unchanged repository; the missing-folder stop runs on the built CLI; T21 lists AC-15, and the AC-02c claim moves from T18 to T19 and T21.

## Findings (verbatim)

### G-13 [stage-1] The AC-14 end-to-end check cannot tell the alias-list name from the commit name
- **Where:** `test/helpers/fixtures.ts:9`, `:15`; `test/integration/fidelity/fidelity.test.ts:156`. **AC:** AC-14.
- **Problem:** the alias entry's name, "Other User", is also the commit name on `b@example.test`, and `b@` has the newest commit among the merged addresses. The expected label would appear even if the alias name were ignored. Only the unit test (`test/unit/analysis/identity.test.ts:67-80`) proves "under the name the alias list gives".
- **Suggested:** give the `FIDELITY_CONFIG` alias a name no commit uses (e.g. "Other Person (alias)"), and assert it in the author table row and in the series label.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-13, verbatim`

### G-14 [stage-1] The AC-13 end-to-end test is titled "without configuration" but always passes `-c`
- **Where:** `test/integration/fidelity/fidelity.test.ts:97`, `:146-151`; test-plan.md:71. **AC:** AC-13.
- **Problem:** every fidelity run passes `-c FIDELITY_CONFIG`, so a regression that applies `.mailmap` only when a config is present would go unnoticed. The behaviour is correct (a reviewer checked it by hand on the built CLI); only the proof is missing.
- **Suggested:** add one built-CLI run with no `-c` on the fidelity repository, and assert that `a-old@` folds into `a@`.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-14, verbatim`

### G-15 [stage-1] The AC-15 end-to-end stop does not assert both people, and no test-holding task claims it
- **Where:** `test/integration/safety/safety.test.ts:88`, `docs/features/lines-code-counter/tasks.json:473-480`. **AC:** AC-15.
- **Problem:** the regex stops at "to two people", so the AC's "names … both people it was mapped to" is only unit-proven. Only T2 claims AC-15, although the exit-5 stop lives in T21's suite. This is the same pattern F-07 fixed for AC-07.
- **Suggested:** extend the regex to `…: "A" \(aliases\[0\]\) and "B" \(aliases\[1\]\)\n$` (matching the actual message), and add AC-15 to T21's `acs` in tasks.json and `tasks/t21-*.md`.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-15, verbatim`

### G-16 [stage-1] The AC-02c default-path case does not assert that no report was written, and the wrong task claims the AC
- **Where:** `test/integration/cli.run.test.ts:83-87`, `docs/features/lines-code-counter/tasks.json:392-397`; test-plan.md:42. **AC:** AC-02c.
- **Problem:** the run from inside the repository with no `--output` checks only the exit code and stderr, while the plan promises "no report is written, in the repo or anywhere else". T18 (render and write) claims AC-02c but has no AC-02c code or test. The proofs are in T13 (preflight) and in the T19/T21 tests, which don't claim it.
- **Suggested:** assert that the default `<name>-lcc.html` does not exist, and take a repository snapshot before and after. Move the AC-02c claim from T18 to T19 and T21 (tasks.json and `tasks/`).
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-16, verbatim`

### G-17 [stage-1] The missing-folder stop is never run on the built CLI
- **Where:** `test/integration/safety/safety.test.ts:157-168` against test-plan.md:83. **AC:** AC-17.
- **Problem:** the plan lists four built-CLI cases (missing folder, plain folder, bare, no commits). The suite runs three; the missing folder is only covered at adapter level (`test/integration/git/repo.test.ts:70-75`).
- **Suggested:** add `stop(join(work, 'nope'), [], 8, /the folder does not exist\n$/)`.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-17, verbatim`
