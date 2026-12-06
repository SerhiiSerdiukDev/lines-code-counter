---
id: T41
title: "Show each line series' dash in the legend and replace the two faint palette colours"
layer: "ui"
deps: []
blocks: ["T42", "T45"]
acs: []
files_hint: ["src/report/viewSwitcher.ts", "test/browser/report.browser.test.ts", "test/unit/report/viewSwitcher.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06"
findings: ["G-09"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T41 — Show each line series' dash in the legend and replace the two faint palette colours

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-06 (G-09), verdict Fix now.

## Definition of Done

Line-chart legend items use pointStyle 'line' and differ in lineDash, asserted in the browser suite; every palette colour has at least 3:1 contrast on white, asserted in a unit test.

## Findings (verbatim)

### G-09 [stage-2] The chart legend still tells series apart by colour only, and two palette colours are too faint (F-22 incomplete)
- **Where:** `src/report/viewSwitcher.ts:31-37`, `:59-69`; `test/browser/report.browser.test.ts:264-269`. **AC:** n/a (US-04/US-05 usability, review F-22).
- **Problem:** the plot lines vary `borderDash`, but every dataset sets `backgroundColor === borderColor` and no legend options are set. Chart.js 4.6.2 draws each legend entry as a filled box, so the dash does not show. Reproduced on a 15-author repo: `chart.legend.legendItems` gives `fill === stroke` for every entry. `#88ccee` and `#ddcc77` have about 1.8:1 and 1.6:1 contrast on white, below the 3:1 of WCAG 1.4.11. The browser test checks only `datasets[].borderDash`.
- **Suggested:** for line charts, set `options.plugins.legend.labels = { usePointStyle: true, pointStyle: 'line', pointStyleWidth: 40 }`, so the legend sample shows the dash. Replace the two light colours with darker ones. Assert in the browser suite that `legendItems[i].pointStyle === 'line'` and that `lineDash` differs between entries.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-09, verbatim`
