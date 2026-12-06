---
id: T54
title: "Check inertness after every browser test in every describe"
layer: "tests"
deps: []
blocks: ["T55"]
acs: ["AC-16b"]
files_hint: ["test/browser/report.browser.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06-2"
findings: ["H-17"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T54 — Check inertness after every browser test in every describe

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-06 second pass (H-17), verdict Fix now.

## Definition of Done

Every browser test, including the same-name and nothing-counted tests, ends with the CSP, page-error and dialog check.

## Findings (verbatim)

### H-17 [stage-2] Not every browser test is checked for inertness (G-10 incomplete)
- **Where:** `test/browser/report.browser.test.ts:344` (same-name test: no `seen`, no check), `:367` (nothing-counted test: no `__csp`/`dialogs` check). **AC:** AC-16b.
- **Problem:** only the first `describe` has `afterEach(expectInert)`. The same-name test switches the chart to authors without any CSP, error or dialog check, against T42's definition of done.
- **Suggested:** register `expectInert` in an `afterEach` in every `describe`, or keep `page`/`seen` at file scope with one file-level `afterEach`.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-17, verbatim`
