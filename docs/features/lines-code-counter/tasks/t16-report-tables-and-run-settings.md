---
id: T16
title: "Render the composition tables, the ignore patterns in effect, the binary count and the alias overrides"
layer: "ui"
deps: ["T15"]
blocks: ["T18"]
acs: ["AC-03", "AC-03b", "AC-05", "AC-06", "AC-15b", "AC-16"]
files_hint: ["src/report/tables.ts", "src/report/format.ts", "test/unit/report/tables.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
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

# T16 — Render the composition tables, the ignore patterns in effect, the binary count and the alias overrides

## Place in the sequence

- **Blocked by:** T15 — Render the report shell: escaping, the embedded JSON block, the con… · **Blocks:** T18 — Assemble the report document and write it atomically with the outpu… · **Wave:** 5, after its deepest dependency (T15, wave 4).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** tables of surviving lines at the checked-out commit, by file type and by author, with counts and shares
> **So that** I can see which kinds of code dominate and whose authored lines make up the living code
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

The HTML tables a team lead reads first, plus the settings that explain which files were left out and whose identities were overridden.

## Inlined context

**Reuses:** `escapeHtml`, the CSS tokens and the composition framing text from T15; this task adds the shared `table()` helper the architecture map names.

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

> | Concept | Convention | Where defined |
> |---|---|---|
> | Determinism | Same clone gives the same report: personal git settings are off, ordering is "largest first, ties by key ascending", numbers use one fixed format (not the system locale), and nothing time-of-run enters the report | §4 choice 6 |
> | Personal data | Names and emails appear only in the author table, the author charts and the alias-override notes. The first screen carries the internal-use, personal-data notice, and every per-author table and chart carries the composition framing (AC-16) | `src/report` |
>
> — `sad.md §8, Determinism, Personal data, abridged` · full text: [sad.md](../sad.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> | Content | AC |
> |---|---|
> | Table by file type and table by author: every row, its line count and its share of the total, largest first. Each author shows name and email. | AC-03, AC-03b |
> | Composition framing next to the author table and each author chart (last changer, composition, not productivity) | AC-16 |
> | Ignore patterns in effect, each with its source (default, configuration file, command line), and the number of files excluded as binary | AC-05, AC-06 |
> | Alias overrides: address, the mailmap's person, the alias list's person (only when there are any) | AC-15b |
>
> — `contracts/cli.md §9.4, tables + settings, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-03 — happy path

> **Given** a clone whose checked-out commit has counted files of several file types written by several authors
> **When** the team lead opens the report
> **Then** the report shows one table of surviving lines per file type and one per author at that commit, each row with its line count and share of the total, ordered from largest to smallest, each author shown by name and email address, and states which commit and date the tables describe
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-03b — happy path

> **Given** a clone with tracked files that have no extension, such as build scripts named without one
> **When** the team lead opens the file-type table
> **Then** those files, and files whose only dot is the first character of their name (such as `.eslintrc`), are counted together under one «(no extension)» file type; a name with several dots takes the part after its last dot (`x.d.ts` counts as `.ts`); and files whose extensions differ only in letter case are counted under one lower-cased file type
>
> — `spec.md §5, AC-03b, verbatim` · full text: [spec.md](../spec.md)

### AC-05 — happy path

> **Given** a clone containing lock files, generated code, build output, vendored code, binary files and images alongside source files
> **When** the team lead runs the tool without any ignore options
> **Then** none of those noise files contribute lines to any table or chart, files the version-control tool treats as binary are excluded even when no pattern matches them, and the report lists the ignore patterns that were in effect and how many files were excluded as binary
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-06 — happy path

> **Given** a team lead who adds their own ignore pattern, for example for snapshot files, on the command line or in their configuration file
> **When** the tool runs
> **Then** files matching that pattern are excluded from every table and chart in addition to the default noise files, and the report lists the team lead's pattern among those in effect
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-15b — cross-context

> **Given** an analysed repository whose own mailmap assigns an email address to one person, and the team lead's alias list assigns the same address to a different person
> **When** the team lead runs the tool
> **Then** the alias list wins: the address's lines are counted for the person the alias list names, and the report notes that the alias list overrode the repository's own mapping for that address
>
> — `spec.md §5, AC-15b, verbatim` · full text: [spec.md](../spec.md)

### AC-16 — happy path

> **Given** any report the tool produced
> **When** the team lead or anyone they share it with reads the author table and the author charts
> **Then** the report states next to them that a line is counted for whoever last changed it, that the figures describe the codebase's composition, and that they are not a measure of anyone's productivity or contribution; and the report's first screen states that it contains contributors' names and email addresses and is meant for internal use
>
> — `spec.md §5, AC-16, verbatim` · full text: [spec.md](../spec.md) · claimed here for the framing beside the author table (`src/report/tables.ts`) (review 2026-12-06-2, H-10)

## Checklist

- [ ] `table({ caption, columns, rows })` helper, every cell escaped — `src/report/tables.ts`
- [ ] File-type table and author table (name + email), rows as given by the model (already ordered), composition framing beside the author table
- [ ] `formatCount` (fixed `,` grouping) and `formatShare` (fixed one-decimal `%`) — no `toLocaleString` — `src/report/format.ts`
- [ ] Settings section: every pattern with its source label (default / configuration file / command line) and the binary-excluded count; overrides table only when non-empty
- [ ] Unit tests on a literal `ReportModel` — `test/unit/report/tables.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| No overrides | No overrides section rendered |
| `(no extension)` row | Rendered as that literal label |
| 1234567 lines | `1,234,567` on every machine |
| Share 0.04 % | Same fixed format, e.g. `0.0%` — pinned by a test |

## Definition of Done

- [ ] `tables.test.ts` proves AC-03 row content and order, AC-03b label, AC-05/AC-06 patterns-with-source and binary count, AC-15b override rows
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
