---
id: T42
title: "Check every browser test for inertness, not only the first page load"
layer: "tests"
deps: ["T41"]
blocks: ["T45"]
acs: ["AC-16b"]
files_hint: ["test/browser/report.browser.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06"
findings: ["G-10"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T42 — Check every browser test for inertness, not only the first page load

## Place in the sequence

- **Blocked by:** T41 · **Source:** review 2026-12-06 (G-10), verdict Fix now.

## Definition of Done

The __csp, pageErrors, consoleErrors, external and dialogs assertions run in an afterEach before the next reload, so each test is checked whatever the order.

## Findings (verbatim)

### G-10 [stage-2] The "logs no error" browser test only covers the first page load (F-21 side effect)
- **Where:** `test/browser/report.browser.test.ts:82-86` (init script resets `__csp`), `:173-176` (`beforeEach` reload), `:271-276`. **AC:** AC-16b, AC-01 (report inertness).
- **Problem:** CSP violations caused by switches in other tests are wiped by the reload before this test reads `__csp`. `consoleErrors`, `external` and `dialogs` build up across tests, so what the test proves depends on order. With `-t` or shuffled order it covers only the first load, and it still passes.
- **Suggested:** run the `__csp`, `pageErrors`, `consoleErrors`, `external` and `dialogs` assertions in an `afterEach`, before the next reload, so every test is checked for inertness.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-10, verbatim`
