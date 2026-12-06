---
id: T33
title: "Make the browser suite order-independent, cover the missing switch paths and give the charts accessible labels"
layer: "tests"
deps: ["T25", "T32"]
blocks: []
acs: ["AC-08", "AC-11", "AC-12"]
files_hint: ["src/report/viewSwitcher.ts", "src/report/charts.ts", "test/browser/report.browser.test.ts", "test/helpers/fixtures.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-05"
findings: ["F-21", "F-22", "F-17"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T33 — Make the browser suite order-independent, cover the missing switch paths and give the charts accessible labels

## Place in the sequence

- **Blocked by:** T25, T32 · **Source:** review 2026-12-05 (F-21, F-22, F-17), verdict Fix now.

## Definition of Done

Each browser test sets its own view; author→fileType, aria-pressed, the stacked incomplete note, keyboard activation, the empty report and distinct labels are asserted; the canvas aria-label names the current view and range and changes on a switch; the palette is colour-blind safe with varied dashes.

## Findings (verbatim)

### F-21 [stage-2] The browser suite depends on test order and misses some switch paths
- **Where:** `test/browser/report.browser.test.ts:177-210` (:209 relies on the clicks at :189-195). **AC:** AC-08, AC-12.
- **Problem:** all tests share one page, so a test run alone with `-t` fails. The suite has no author→fileType switch, no `aria-pressed` check, no check of the stacked chart's incomplete-year note, and no keyboard press.
- **Suggested:** have each test set its own starting view (or reload the page), and add the missing paths. The empty-report case comes with F-18.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-21, verbatim`

### F-22 [stage-2] Chart accessibility: a fixed screen-reader label, and series that differ only by colour
- **Where:** `src/report/charts.ts:51`, `src/report/viewSwitcher.ts:9`, `:65`. **AC:** n/a (US-04/US-05 usability).
- **Problem:** `aria-label` never changes on a view switch. Series are told apart by colour only, and the palette has two close greens (`#1a7f37`, `#2da44e`) and red/green pairs.
- **Suggested:** in `render()`, set `aria-label` to name the current view and range, and note an incomplete last year. Use a colour-blind-safe palette and vary `borderDash` across series. Add a browser assertion that the label changes.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-22, verbatim`

### F-17 [stage-2] Author chart series can share a label
- **Where:** `src/analysis/views.ts:115-118` (label is `person.name` only), `src/report/viewSwitcher.ts:28`. **AC:** AC-11, AC-13/AC-14 (US-06).
- **Problem:** two people with the same name, or one person with two addresses not yet merged, get identical legend and tooltip text. A real author named "Others" looks the same as the «Others» bucket. Reproduced.
- **Suggested:** when a view has duplicate labels, or a non-others series is labelled `Others`, show `Name <email>` for those series only. Add a unit test and a browser assertion.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-17, verbatim`
