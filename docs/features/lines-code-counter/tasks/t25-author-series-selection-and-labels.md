---
id: T25
title: "Fill the chart series with current authors first and departed authors by peak, and keep series labels distinct"
layer: "domain"
deps: []
blocks: []
acs: ["AC-11"]
files_hint: ["src/analysis/views.ts", "test/unit/analysis/views.test.ts", "docs/features/lines-code-counter/spec.md", "docs/features/lines-code-counter/contracts/cli.md"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-05"
findings: ["F-02", "F-17"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T25 — Fill the chart series with current authors first and departed authors by peak, and keep series labels distinct

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-05 (F-02, F-17), verdict Fix now.

## Definition of Done

Series slots go to keys present at the latest period (by value there), then departed keys by peak value, «Others» only when keys remain; duplicate labels or a real "Others" show "Name <email>"; spec AC-11 and cli.md D5 state the rule; unit tests cover ≤10 current+departed, >10 current, a peak tie and duplicate labels.

## Findings (verbatim)

### F-02 [stage-1] The author chart fills series slots with departed authors in email order and adds «Others» when 10 or fewer are current
- **Where:** `src/analysis/views.ts:78-89`. **AC:** AC-11 (cli.md D5).
- **Problem:** series keys come from *all* periods. Keys with 0 at the latest point are sorted by key, so «Others» appears even when 10 or fewer authors are current.
- **Verdict:** **Fix now, with a spec change (owner decision).** Fill the series slots with authors present at the latest point first, ranked by their lines there. Fill any remaining slots up to 10 with departed authors, ranked by their **peak** line count. Everyone else goes into «Others». The fix must tighten AC-11 in spec §5 and D5 in contracts/cli.md to this rule, and pin it with unit tests: 10 or fewer current plus departed authors, more than 10 current, and a tie on peak.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-02, verbatim`

### F-17 [stage-2] Author chart series can share a label
- **Where:** `src/analysis/views.ts:115-118` (label is `person.name` only), `src/report/viewSwitcher.ts:28`. **AC:** AC-11, AC-13/AC-14 (US-06).
- **Problem:** two people with the same name, or one person with two addresses not yet merged, get identical legend and tooltip text. A real author named "Others" looks the same as the «Others» bucket. Reproduced.
- **Suggested:** when a view has duplicate labels, or a non-others series is labelled `Others`, show `Name <email>` for those series only. Add a unit test and a browser assertion.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-17, verbatim`
