---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-05"
feature_size: "L"
ticket: ""
---

# 0006 — Precompute every chart view in the analysis core

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `design` pass

## Context

Each over-time chart (line and stacked column) switches between monthly and yearly granularity and between file-type and author series. Several acceptance criteria define what a view must contain. A yearly value is the December sample point, or the latest point for an incomplete last year, which is also marked (AC-09, AC-09b). Months without commits carry the last composition forward (AC-10). Only the ten largest series at the latest sample point are shown, plus «others» (AC-11). Column heights equal the total (AC-12). These rules have to be computed either in Node before the report is written, or in the report's own script in the browser.

## Decision drivers

- The rules behind AC-09, AC-09b, AC-10, AC-11 and AC-12 must be unit-testable on plain data. `analysis` is the pure, tested core (repo ADR-0002).
- The consistency-of-totals NFR is checked inside report generation and fails the run on a mismatch (spec §6). It should check the very numbers the charts display.
- Report size must be ≤ 5 MB for 72 monthly sample points × 100 authors × 50 file types (spec §6).
- The report is one static file with inlined Chart.js and embedded JSON (repo ADR-0004). Its script is not type-checked or linted.

## Considered options

1. **Precompute all four views in `analysis`.** A pure function produces, per view, the period labels, at most eleven series (top ten plus «others»), the per-period totals and the incomplete-last-year flag. The report embeds these, and the browser script only selects which precomputed view each chart shows.
2. **Compute views in the browser.** The report embeds the full monthly composition by file type and by author. The inline script derives yearly values, the top ten, «others» and the incomplete-year flag when the team lead switches views.

## Decision outcome

**Chosen:** option 1. Every rule an acceptance criterion depends on lives in typed, linted, unit-tested code. The totals check covers exactly what is drawn. The browser script shrinks to a few lines of view switching. The embedded data stays tiny: 4 views × ≤ 11 series × ≤ 72 periods.

## Consequences

**Positive**
- AC-09/09b/10/11/12 are covered by `analysis` unit tests. The report's browser tests only need to check that each switch shows the right precomputed view.
- The size NFR is met by a wide margin, and the full author and file-type lists appear only in the HTML tables.

**Negative**
- A new kind of view (for example top 20, or a cross of file type and author) means regenerating the report. The browser cannot derive it.

**Neutral**
- The report model is a plain serialisable object. It doubles as the fixture for report rendering tests.

## Links

- Spec: [[../spec.md]] US-04, US-05; AC-04, AC-08–AC-12; §6 NFR (consistency of totals, report size)
- SAD: [[../sad.md]] §5, §8, §10
- Related ADR: [[0001-build-the-cli-and-the-report-as-two-surfaces]]; repo [[../../../adr/0004-emit-one-self-contained-html-with-inlined-chartjs]]
