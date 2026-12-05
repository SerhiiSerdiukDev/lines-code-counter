---
id: T22
title: "Open the generated report in a headless browser and prove the switches, the marks and that nothing injected runs"
layer: "tests"
deps: ["T19"]
blocks: []
acs: ["AC-08", "AC-09b", "AC-11", "AC-12", "AC-16b"]
files_hint: ["test/browser/", "package.json", "package-lock.json", "vitest.config.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---
<!-- Self-contained task. Every inlined chunk ends with a provenance signature
`<file> §<section>, <identifier>, verbatim|abridged`. An inline is a snapshot taken at breakdown
time (2026-12-05); the source always wins.

To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous, or
contradicts the code in front of you, open the named file for the full text and follow that. Do not
invent the missing part. -->

# T22 — Open the generated report in a headless browser and prove the switches, the marks and that nothing injected runs

## Place in the sequence

- **Blocked by:** T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Blocks:** none · **Wave:** 8, after its deepest dependency (T19, wave 7).
- **Lane:** shares `package-lock.json, package.json` with T1 — serialized.

## Why (user story)

> **As a** team lead
> **I want** the same history as a stacked-column chart with the same switches
> **So that** I can see how the parts add up to the whole at each point in time
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

The only proof that the views actually switch in a browser — the logic is unit-tested, the clicking is not.

## Inlined context

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Browser-level tests for the report surface (ADR-0001) need a headless browser, a heavy development dependency | Low | `plan-tests` chooses the lightest runner that can open a file and click the switches; keep the browser suite small, with logic covered by `analysis` unit tests (ADR-0006) | Serhii Serdiuk |
>
> — `sad.md §11, browser test risk, abridged` · full text: [sad.md](../sad.md)

> **Chosen:** option 1. Every rule an acceptance criterion depends on lives in typed, linted, unit-tested code. The totals check covers exactly what is drawn. The browser script shrinks to a few lines of view switching. The embedded data stays tiny: 4 views × ≤ 11 series × ≤ 72 periods.
>
> — `adr/0006 §Decision outcome, ADR-0006, verbatim` · full text: [adr/0006](../adr/0006-precompute-every-chart-view-in-the-analysis-core.md)

**Runner:** use the one `test-plan.md` names if `/sdd:plan-tests` has run; otherwise the lightest headless runner that can open a `file://` URL, click and read the DOM. It is a devDependency only — the report itself gets no new library. Keep the suite small.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> | # | Invariant | AC |
> |---|---|---|
> | D1 | Monthly `periods` run from the first commit's UTC month to the checked-out commit's UTC month, one per month. A month with no commit repeats the previous month's composition. | AC-08, AC-10 |
> | D2 | A yearly value is the composition at that year's December sample point, or at the checked-out commit for the last year. It is never a sum. | AC-09, AC-09b |
> | D3 | `incompleteLastPeriod` is `true` only for yearly views whose last year ends before December | AC-09b |
> | D5 | Series order: the value at the latest period, descending, with ties by `key` ascending. «Others» is last. With ≤ 10 entries there is no «others» series. | AC-11, sad.md §8 Determinism |
>
> — `contracts/cli.md §9.3, D1, D2, D3, D5, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-08 — happy path

> **Given** a clone whose analysed history spans several calendar years
> **When** the team lead opens the line chart in the report
> **Then** the chart shows one point per month from the month of the first commit to the month of the checked-out commit (not the month of the run), the team lead can switch it to one point per year, and can switch its series between file types and authors without regenerating the report
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-09b — domain invariant

> **Given** a history whose last calendar year ends before December, because the checked-out commit falls earlier in that year
> **When** the team lead switches the line chart to yearly granularity
> **Then** that year's value equals the composition at its latest sample point (the checked-out commit), and the chart marks that year as incomplete
>
> — `spec.md §5, AC-09b, verbatim` · full text: [spec.md](../spec.md)

### AC-11 — happy path

> **Given** more than ten authors (or file types) at the latest sample point
> **When** the team lead views a chart by author (or by file type)
> **Then** the chart shows the ten largest at the latest sample point as separate series and groups the rest into one «others» series (with ten or fewer, every one is its own series and there is no «others»), while the tables still list every author and file type individually
>
> — `spec.md §5, AC-11, verbatim` · full text: [spec.md](../spec.md)

### AC-12 — happy path

> **Given** the same clone as in AC-08
> **When** the team lead opens the stacked-column chart
> **Then** each column stacks the file types (or authors) of one month or one year, the column height equals the total surviving lines at that point, and the same monthly/yearly and file type/author switches work as on the line chart
>
> — `spec.md §5, AC-12, verbatim` · full text: [spec.md](../spec.md)

### AC-16b — happy path

> **Given** an analysed repository whose file paths, author names or commit text contain markup or script
> **When** the team lead opens the report
> **Then** that content is shown as plain text exactly as written and nothing from the analysed repository runs in the browser
>
> — `spec.md §5, AC-16b, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Generate reports from two fixtures with the built CLI: multi-year history ending before December with > 10 authors; the injection fixture from T21
- [ ] Assert default view monthly × file type with one point per month; toggle yearly → one point per year, last marked incomplete; toggle authors → ≤ 11 series incl. «Others»; stacked chart toggles independently
- [ ] Assert zero network requests and no dialog/console error from injected content; CSP violations count = 0 for the report's own scripts
- [ ] Wire a separate script/project so `npm test` stays fast if the runner is heavy — `vitest.config.ts`, `package.json`

## Edge cases

| Case | Behaviour |
|---|---|
| Browser binary not installed in CI | Install step added to CI or the suite is gated — decide with the owner, never silently skipped |
| Canvas pixels | Assert on the Chart.js instance's data, not pixels |

## Definition of Done

- [ ] the browser suite passes locally and in CI and covers each listed AC
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
