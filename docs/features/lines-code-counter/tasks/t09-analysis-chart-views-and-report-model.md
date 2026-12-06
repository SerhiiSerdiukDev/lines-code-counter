---
id: T9
title: "Precompute the four chart views and define the ReportModel consumed by the report"
layer: "domain"
deps: ["T7", "T8"]
blocks: ["T14", "T15"]
acs: ["AC-04", "AC-09", "AC-09b", "AC-11", "AC-12"]
files_hint: ["src/analysis/views.ts", "src/analysis/reportModel.ts", "test/unit/analysis/views.test.ts"]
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

# T9 — Precompute the four chart views and define the ReportModel consumed by the report

## Place in the sequence

- **Blocked by:** T7 — Select one sample point per UTC month along the first-parent timeli…, T8 — Aggregate per-path line counts into the composition at a sample poi… · **Blocks:** T14 — Walk the sample points with incremental re-blame, emit progress and…, T15 — Render the report shell: escaping, the embedded JSON block, the con… · **Wave:** 3, after its deepest dependency (T7, wave 2).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** a line chart of surviving lines over the repository's history, switchable between monthly and yearly and between file type and author
> **So that** I can see which kinds of code and whose code are growing or shrinking
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

> **As a** team lead
> **I want** the same history as a stacked-column chart with the same switches
> **So that** I can see how the parts add up to the whole at each point in time
>
> — `spec.md §4, US-05, verbatim` · full text: [spec.md](../spec.md)

Every rule the charts display — yearly value, incomplete year, top ten plus others, equal totals — is computed here once, so the browser only selects a view.

## Inlined context

> **Chosen:** option 1. Every rule an acceptance criterion depends on lives in typed, linted, unit-tested code. The totals check covers exactly what is drawn. The browser script shrinks to a few lines of view switching. The embedded data stays tiny: 4 views × ≤ 11 series × ≤ 72 periods.
>
> — `adr/0006 §Decision outcome, ADR-0006, verbatim` · full text: [adr/0006](../adr/0006-precompute-every-chart-view-in-the-analysis-core.md)

> **The report model (the `analysis` → `report` contract, ADR-0006).** The model is a plain, serialisable object holding:
> - the analysed repository root, and the checked-out commit and its date;
> - the current-composition tables by file type and by author, with every row, its count and its share, and each author's name and email;
> - four chart views (monthly and yearly × file type and author). Each view carries ordered period labels, at most eleven series (ten largest at the latest sample point plus «others»), the total per period and an incomplete-last-year flag;
> - the ignore patterns in effect, the number of files excluded as binary, and the alias-list overrides of the repository's mailmap.
>
> The browser script only selects among the precomputed views. It computes nothing that an acceptance criterion depends on.
>
> — `sad.md §5, report model, verbatim` · full text: [sad.md](../sad.md)

> | Report size | ≤ 5 MB for 72 monthly sample points × 100 authors × 50 file types | generation test on synthetic aggregates of that size |
>
> — `spec.md §6, Report size NFR, verbatim` · full text: [spec.md](../spec.md)

> Dependencies point inward. `analysis` and `config` import only `shared`. `pipeline` imports `analysis`, `config` and `shared`, and declares the ports that `git` and `report` satisfy structurally. Only `cli` imports adapters.
>
> — `sad.md §5, dependency direction, abridged` · full text: [sad.md](../sad.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> ```ts
> interface ReportData {
>   schemaVersion: 1;
>   views: {
>     monthlyFileType: ChartView;
>     monthlyAuthor: ChartView;
>     yearlyFileType: ChartView;
>     yearlyAuthor: ChartView;
>   };
> }
>
> interface ChartView {
>   granularity: 'monthly' | 'yearly';
>   dimension: 'fileType' | 'author';
>   /** Ascending, contiguous, no gaps. 'YYYY-MM' (monthly) or 'YYYY' (yearly), UTC. */
>   periods: string[];
>   /** ≤ 11 entries: the ten largest at the latest period, then 'others' only when there are more than ten. */
>   series: Series[];
>   /** totals[i] = surviving lines at periods[i]; same length as periods. */
>   totals: number[];
>   /** yearly only: the last year ends before December (its value is the checked-out commit's). Always false for monthly. */
>   incompleteLastPeriod: boolean;
> }
>
> interface Series {
>   /** fileType: '.ts' | '(no extension)'; author: author key (lower-cased email); others: '(others)'. */
>   key: string;
>   /** fileType: same as key; author: display name; others: 'Others'. */
>   label: string;
>   isOthers: boolean;
>   /** Whole numbers ≥ 0, one per period. */
>   values: number[];
> }
> ```
>
> — `contracts/cli.md §9.2, ReportData schema, verbatim` · full text: [cli.md](../contracts/cli.md)

> | # | Invariant | AC |
> |---|---|---|
> | D1 | Monthly `periods` run from the first commit's UTC month to the checked-out commit's UTC month, one per month. A month with no commit repeats the previous month's composition. | AC-08, AC-10 |
> | D2 | A yearly value is the composition at that year's December sample point, or at the checked-out commit for the last year. It is never a sum. | AC-09, AC-09b |
> | D3 | `incompleteLastPeriod` is `true` only for yearly views whose last year ends before December | AC-09b |
> | D4 | For every period `i`: `Σ series[*].values[i] === totals[i]`. The file-type and author views of one granularity have identical `totals`. | AC-04, AC-12 |
> | D5 | Series order: the value at the latest period, descending, with ties by `key` ascending. «Others» is last. With ≤ 10 entries there is no «others» series. | AC-11, sad.md §8 Determinism |
> | D6 | Size: 4 views × ≤ 11 series × ≤ periods. The full author and file-type lists appear only in the HTML tables. | NFR report size ≤ 5 MB, ADR-0006 |
>
> — `contracts/cli.md §9.3, Invariants D1–D6, verbatim` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-04 — domain invariant

> **Given** any report the tool produced
> **When** the team lead compares the totals of the file-type table, the author table and the overall count, at the checked-out commit or at any sample point in the charts
> **Then** all three totals are the same number, because every surviving line belongs to exactly one author and exactly one file type
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-09 — domain invariant

> **Given** a history containing a completed calendar year with twelve monthly sample points
> **When** the team lead switches the line chart to yearly granularity
> **Then** that year's value equals the composition at its December sample point, not the sum of its monthly values
>
> — `spec.md §5, AC-09, verbatim` · full text: [spec.md](../spec.md)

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

## Checklist

- [ ] `ReportModel` type: repo root, head sha + date, tables (T8), four `ChartView`s, patterns in effect with source, binary-excluded count, alias overrides — `src/analysis/reportModel.ts`
- [ ] `buildViews(points: { month, composition }[], authors)` → the four views — `src/analysis/views.ts`
- [ ] Yearly: value at December's point, else (last year) HEAD's point; `incompleteLastPeriod` true only when the last year has no December point; never sum
- [ ] Top ten per view chosen at the latest period, order D5, «others» = sum of the rest per period, present only when > 10
- [ ] Assert D4 for every view and period (reuse T8's `assertTotals`)
- [ ] Unit tests per invariant D1–D5 — `test/unit/analysis/views.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| Exactly 10 authors | No «others» series |
| 11 authors | Ten series + «others» |
| Author large in 2020, gone by HEAD | Ranked by the latest period → may fall into «others» |
| HEAD in December | `incompleteLastPeriod` false |
| History starting in November | First year is not marked (only the *last* year can be incomplete) |

## Definition of Done

- [ ] `views.test.ts` proves AC-09, AC-09b, AC-11, AC-12 and D4 (AC-04) on plain data
- [ ] 4 views × ≤ 11 series asserted
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
