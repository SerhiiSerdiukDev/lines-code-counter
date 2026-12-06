---
id: T8
title: "Aggregate per-path line counts into the composition at a sample point, assert equal totals and build the current tables"
layer: "domain"
deps: ["T1"]
blocks: ["T9"]
acs: ["AC-03", "AC-04"]
files_hint: ["src/analysis/composition.ts", "src/analysis/tables.ts", "test/unit/analysis/composition.test.ts", "test/unit/analysis/tables.test.ts"]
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

# T8 — Aggregate per-path line counts into the composition at a sample point, assert equal totals and build the current tables

## Place in the sequence

- **Blocked by:** T1 — Register every CLI error code with its exit number, the shared valu… · **Blocks:** T9 — Precompute the four chart views and define the ReportModel consumed… · **Wave:** 2, after its deepest dependency (T1, wave 1).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** tables of surviving lines at the checked-out commit, by file type and by author, with counts and shares
> **So that** I can see which kinds of code dominate and whose authored lines make up the living code
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

Produces the per-file-type and per-author totals at one point, enforces the totals invariant, and shapes the two current-composition tables.

## Inlined context

> | Concept | Convention | Where defined |
> |---|---|---|
> | Determinism | Same clone gives the same report: personal git settings are off, ordering is "largest first, ties by key ascending", numbers use one fixed format (not the system locale), and nothing time-of-run enters the report | §4 choice 6 |
> | Totals invariant | At every sample point and at the checked-out commit, file-type total = author total = overall total. It is unit-tested in `analysis` and asserted again before rendering; a mismatch is an internal error and nothing is written | `src/analysis`, `src/pipeline` |
>
> — `sad.md §8, Determinism, Totals invariant, abridged` · full text: [sad.md](../sad.md)

> | Consistency of totals | file-type total = author total = overall total at the checked-out commit and at every sample point, 100% of reports | unit test on the aggregation, plus a check inside the report generation that fails the run on a mismatch |
>
> — `spec.md §6, Consistency of totals NFR, verbatim` · full text: [spec.md](../spec.md)

> the current-composition tables by file type and by author, with every row, its count and its share, and each author's name and email;
>
> — `sad.md §5, report model, tables, abridged` · full text: [sad.md](../sad.md)

> Dependencies point inward. `analysis` and `config` import only `shared`. `pipeline` imports `analysis`, `config` and `shared`, and declares the ports that `git` and `report` satisfy structurally. Only `cli` imports adapters.
>
> — `sad.md §5, dependency direction, abridged` · full text: [sad.md](../sad.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `path` | `RelPath` | | |
> | `commitSha` | `CommitSha` | | blame contributes only «commit SHA → line count» per file (ADR-0003) |
> | `lines` | integer ≥ 0 | | blank lines count; carried over in memory between sample points unless the path was touched (ADR-0002) |
>
> — `data-model.md §Entities, line_count, abridged` · full text: [data-model.md](../data-model.md)

> **Invariant:** at every sample point, file-type total = author total = overall total (AC-04, AC-09;
> §8 Totals invariant). A mismatch is an internal error and nothing is written.
>
> — `data-model.md §Entities, sample_point invariant, verbatim` · full text: [data-model.md](../data-model.md)

## API contract

> | Exit | `ErrorCode` (repo form) | Neutral id | Raised when | Message template (after `lcc: `) | AC / flow |
> |---|---|---|---|---|---|
> | 1 | `TOTALS_MISMATCH` | `analysis.totals_mismatch` | File-type, author and overall totals differ at a sample point or at the checked-out commit | `internal error: totals differ at <period> (file types <a>, authors <b>, overall <c>); no report written` | AC-04, NFR consistency, US-01/US-02 flows |
>
> — `contracts/cli.md §6, TOTALS_MISMATCH, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-03 — happy path

> **Given** a clone whose checked-out commit has counted files of several file types written by several authors
> **When** the team lead opens the report
> **Then** the report shows one table of surviving lines per file type and one per author at that commit, each row with its line count and share of the total, ordered from largest to smallest, each author shown by name and email address, and states which commit and date the tables describe
>
> — `spec.md §5, AC-03, verbatim` · full text: [spec.md](../spec.md)

### AC-04 — domain invariant

> **Given** any report the tool produced
> **When** the team lead compares the totals of the file-type table, the author table and the overall count, at the checked-out commit or at any sample point in the charts
> **Then** all three totals are the same number, because every surviving line belongs to exactly one author and exactly one file type
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Input per point: `{ path, fileType, counts: ReadonlyMap<CommitSha, number> }[]` + `authorOf(sha)` (plain data / function, no imports from `config` or `git`)
- [ ] `composeAt(entries, authorOf)` → `{ byFileType: Map, byAuthor: Map, total }` — `src/analysis/composition.ts`
- [ ] `assertTotals(composition, periodLabel)` → `AppError("TOTALS_MISMATCH", …)` with the cli.md §6 message when the three totals differ
- [ ] `buildTables(composition, authors)` → rows `{ key, label, email?, lines, share }` ordered lines desc, ties by key asc; shares as exact ratios (formatting is the report's job) — `src/analysis/tables.ts`
- [ ] Unit tests incl. a deliberately broken input to hit the mismatch — `test/unit/analysis/`

## Edge cases

| Case | Behaviour |
|---|---|
| Zero counted files at a point | All totals 0, empty tables, no error |
| Two authors with equal lines | Ordered by author key ascending |
| A commit SHA with no author mapping | Programming error: throw a plain `Error` (internal, exit 1), not a silent drop |
| Share of a 0 total | Share 0, never `NaN` |

## Definition of Done

- [ ] `composition.test.ts` proves AC-04 equality and the `TOTALS_MISMATCH` message
- [ ] `tables.test.ts` proves AC-03 ordering, counts and shares
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
