---
id: T52
title: "Close the remaining proof gaps: internal error, git too old, usage errors, single commit, progress format, and the December value"
layer: "tests"
deps: ["T50"]
blocks: ["T55"]
acs: ["AC-09"]
files_hint: ["test/unit/cli/main.test.ts", "test/unit/cli/progressPrinter.test.ts", "test/integration/cli.smoke.test.ts", "test/browser/report.browser.test.ts", "docs/features/lines-code-counter/test-plan.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06-2"
findings: ["H-09", "H-11"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T52 — Close the remaining proof gaps: internal error, git too old, usage errors, single commit, progress format, and the December value

## Place in the sequence

- **Blocked by:** T50 · **Source:** review 2026-12-06 second pass (H-09, H-11), verdict Fix now.

## Definition of Done

run() is unit-tested with a throwing fake (exit 1, one line, stack only with --verbose); the built CLI gives exit 7 with a fake old git on PATH and exit 2 for an extra positional and a bad --jobs; the single-commit yearly view is asserted incomplete end to end; formatProgress / createProgressPrinter are unit-tested; the browser test asserts the yearly total equals December's monthly total for 2022 and 2023; test-plan rows match what the tests prove.

## Findings (verbatim)

### H-09 [stage-1] Several test-plan rows point at tests that do not prove what the row says
- **Where:** `test-plan.md:127`, `:125`, `:126`, `:121`, `:64`, `:85`, `:109`; `src/cli/main.ts:142-145`; `src/cli/progressPrinter.ts:4-30`; `test/integration/git/run.test.ts:167`; `test/integration/cli.smoke.test.ts:54-58`; `test/integration/progress/cadence.test.ts:48`. **AC:** n/a (cli.md §5, §6 rows 1, 2, 7).
- **Problem:** behaviour is correct when probed by hand, but unproven:
  - internal error: exit 1, one `lcc: internal error: …` line, stack only with `--verbose`. No test calls `run()`.
  - git too old: exit 7, stopping before the repository check, on the built CLI. The test injects a runner instead.
  - usage errors: exit 2 for an extra positional and bad `--jobs` on the built CLI. Only unit-tested; the smoke test asserts only `status != 0`.
  - single commit: the yearly view marked incomplete is not asserted end to end.
  - "no git history query ran" for the stop cases: only the unit preflight tests check it.
  - cli.md §5 sampling-counts format and in-place TTY rewrite: no test.
- **Suggested:** add a `run()` unit test with a throwing fake, a built-CLI exit-7 case with a fake git on PATH, built-CLI exit-2 cases, `formatProgress` / `createProgressPrinter` unit tests, and the missing end-to-end assertions. Reword any row that truly cannot be proven at the level it claims.
- **Verdict:** **Fix now: add the tests**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-09, verbatim`

### H-11 [stage-1] AC-09 ("December value, not a sum") is never asserted on a generated report
- **Where:** `test/unit/analysis/views.test.ts:50-57`, `test/browser/report.browser.test.ts:236-249`. **AC:** AC-09.
- **Problem:** the only proof uses literal data. The browser test compares yearly column sums with the data block's own yearly totals, which is circular.
- **Suggested:** in the 12-author browser fixture, assert `totals.yearly[i] === totals.monthly[months.indexOf('YYYY-12')]` for 2022 and 2023.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-11, verbatim`
