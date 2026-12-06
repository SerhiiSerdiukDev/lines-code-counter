---
id: T32
title: "Explain an empty report instead of drawing blank charts, and carry Chart.js's full licence"
layer: "ui"
deps: ["T24"]
blocks: []
acs: ["AC-01", "AC-05"]
files_hint: ["src/report/charts.ts", "src/report/render.ts", "src/report/viewSwitcher.ts", "src/report/tables.ts", "test/unit/report/", "docs/features/lines-code-counter/adr/0001-*.md"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-05"
findings: ["F-18", "F-23"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T32 — Explain an empty report instead of drawing blank charts, and carry Chart.js's full licence

## Place in the sequence

- **Blocked by:** T24 · **Source:** review 2026-12-05 (F-18, F-23), verdict Fix now.

## Definition of Done

With zero counted lines the charts are replaced by a note pointing at the patterns; a <noscript> line exists; ADR-0001 §Consequences notes the choice; the inlined script carries the full MIT notices of Chart.js and @kurkle/color.

## Findings (verbatim)

### F-18 [stage-2] Empty-data state: blank charts and a header-only table, with no explanation
- **Where:** `src/report/tables.ts:44-58`, `src/report/viewSwitcher.ts:59-66`, `src/report/charts.ts:51`. **AC:** AC-01, AC-05 (feature ADR-0001 §Consequences; screens.md was never written).
- **Problem:** on a repository with no counted lines, the report shows "Total 0 / 0.0%" and two empty charts with 0–1 axes, with no message. There is no `<noscript>` fallback.
- **Suggested:** when `tables.total === 0`, render a short note ("No counted lines at this commit: every file is ignored or binary; see the patterns below") in place of the charts. Add a `<noscript>` line, add an empty report to the browser suite, and note the choice in ADR-0001 §Consequences.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-18, verbatim`

### F-23 [stage-2] Chart.js licence: only the one-line banner travels with the report
- **Where:** `src/report/charts.ts:20`. **AC:** n/a (repo ADR-0004: the report is shared as is).
- **Problem:** the full MIT permission notices of Chart.js and @kurkle/color are not in the report, though every shared copy redistributes the library.
- **Suggested:** append the full licence text as a `/*! … */` comment to the inlined script. `cspHash` recomputes the hash, and safety.test.ts:139 already removes `/*! */` blocks before its URL check.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-23, verbatim`
