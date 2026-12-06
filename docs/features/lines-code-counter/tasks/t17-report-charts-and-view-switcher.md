---
id: T17
title: "Inline Chart.js and render the line and stacked-column charts with their view switches"
layer: "ui"
deps: ["T15"]
blocks: ["T18"]
acs: ["AC-08", "AC-09b", "AC-11", "AC-12", "AC-16"]
files_hint: ["src/report/charts.ts", "src/report/viewSwitcher.ts", "test/unit/report/charts.test.ts"]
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

# T17 — Inline Chart.js and render the line and stacked-column charts with their view switches

## Place in the sequence

- **Blocked by:** T15 — Render the report shell: escaping, the embedded JSON block, the con… · **Blocks:** T18 — Assemble the report document and write it atomically with the outpu… · **Wave:** 5, after its deepest dependency (T15, wave 4).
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

Both over-time charts and the two toggles each — the browser selects one of four precomputed views and redraws, nothing else.

## Inlined context

**Reuses:** `renderPage` inline-script slot + CSP hashing, CSS tokens and the composition framing text from T15.

> The only UI is the **generated report**: a static HTML file, not an app. Reuse means: every new table or chart goes through the same `src/report/` renderer and helpers. Don't add a second chart library or a CSS framework.
>
> - **Component library / design system:** none. Small render helpers in `src/report/` (`table()`, `chart()` sections), to be scaffolded.
> - **Design tokens:** CSS custom properties in the single inlined `<style>` block in `src/report/` (to be scaffolded).
> - **Styling approach:** vanilla CSS, inlined. No Tailwind and no build step for the report.
> - **Shared primitives:** HTML-escape helper, the table renderer, and a Chart.js config builder for `line` and stacked `bar` (`scales.x.stacked` / `scales.y.stacked`).
> - **State / data-fetching:** none. Data is embedded as a JSON `<script type="application/json">` block that the chart init script reads.
> - **Closest UI precedent:** none yet. The first report feature sets it.
>
> — `docs/architecture-map.md §Frontend / UI foundation, reuse rules, verbatim` · full text: [architecture-map.md](../../../architecture-map.md)

>    - **Report UI architecture.** This is inline and not an ADR, because repo ADR-0004 already excludes the alternatives (server-rendered pages, or an SPA framework with a build step). The report is one static HTML document. Tables are rendered to escaped HTML by `src/report` at generation time. Charts are drawn in the browser by the inlined Chart.js from one embedded JSON data block. View state is two in-memory toggles per chart (granularity and dimension). There is no routing, no state library and no persistence between page loads.
>
> — `sad.md §4, report UI architecture, verbatim` · full text: [sad.md](../sad.md)

> **Chosen:** option 1. Every rule an acceptance criterion depends on lives in typed, linted, unit-tested code. The totals check covers exactly what is drawn. The browser script shrinks to a few lines of view switching. The embedded data stays tiny: 4 views × ≤ 11 series × ≤ 72 periods.
>
> — `adr/0006 §Decision outcome, ADR-0006, verbatim` · full text: [adr/0006](../adr/0006-precompute-every-chart-view-in-the-analysis-core.md)

Chart.js API: look up the current UMD file path and the stacked-bar/line options with Context7 before writing them (project rule).

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> | Content | AC |
> |---|---|
> | Composition framing next to the author table and each author chart (last changer, composition, not productivity) | AC-16 |
> | Line chart and stacked-column chart, each with granularity and dimension switches, defaulting to monthly by file type | AC-08, AC-12 |
>
> — `contracts/cli.md §9.4, charts, abridged` · full text: [cli.md](../contracts/cli.md)

> | # | Invariant | AC |
> |---|---|---|
> | D1 | Monthly `periods` run from the first commit's UTC month to the checked-out commit's UTC month, one per month. A month with no commit repeats the previous month's composition. | AC-08, AC-10 |
> | D3 | `incompleteLastPeriod` is `true` only for yearly views whose last year ends before December | AC-09b |
> | D5 | Series order: the value at the latest period, descending, with ties by `key` ascending. «Others» is last. With ≤ 10 entries there is no «others» series. | AC-11, sad.md §8 Determinism |
>
> — `contracts/cli.md §9.3, invariants the script relies on, abridged` · full text: [cli.md](../contracts/cli.md)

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

### AC-16 — happy path

> **Given** any report the tool produced
> **When** the team lead or anyone they share it with reads the author table and the author charts
> **Then** the report states next to them that a line is counted for whoever last changed it, that the figures describe the codebase's composition, and that they are not a measure of anyone's productivity or contribution; and the report's first screen states that it contains contributors' names and email addresses and is meant for internal use
>
> — `spec.md §5, AC-16, verbatim` · full text: [spec.md](../spec.md) · claimed here for the framing beside each chart (`src/report/charts.ts`) (review 2026-12-06-2, H-10)

## Checklist

- [ ] `chartJsSource()` — read the Chart.js UMD file from `node_modules` at render time (resolve via `createRequire`), inlined as one script — `src/report/charts.ts`
- [ ] Chart sections: line chart and stacked-column chart (`scales.x.stacked`, `scales.y.stacked`), each with granularity (monthly/yearly) and dimension (file type/author) toggles, default monthly × file type; framing text beside author views
- [ ] Switcher script (static string, no repository data inside it): reads `#lcc-data`, picks `views[granularity+dimension]`, rebuilds datasets, marks the last period «(incomplete)» when `incompleteLastPeriod` — `src/report/viewSwitcher.ts`
- [ ] Unit tests on the rendered HTML string: two canvases, four toggles, Chart.js inlined once, script hashes listed in CSP — `test/unit/report/charts.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| `isOthers` series | Drawn last with a neutral colour |
| Yearly view, incomplete last year | Label shows the mark on both charts |
| Switching one chart | Does not change the other chart's view |
| No JavaScript in the viewer | Tables still readable; charts absent |

## Definition of Done

- [ ] `charts.test.ts` proves both charts, the four toggles and the inlined Chart.js (AC-08, AC-12 markup)
- [ ] switching behaviour (AC-08, AC-09b, AC-11, AC-12) is exercised in the browser test T22
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
