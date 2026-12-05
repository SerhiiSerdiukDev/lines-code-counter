---
id: T14
title: "Walk the sample points with incremental re-blame, emit progress and assemble the ReportModel"
layer: "app"
deps: ["T5", "T6", "T9", "T13"]
blocks: ["T19"]
acs: ["AC-04", "AC-08", "AC-10"]
files_hint: ["src/pipeline/run.ts", "src/pipeline/progress.ts", "test/unit/pipeline/run.test.ts", "test/unit/pipeline/progress.test.ts"]
owner: "Serhii Serdiuk"
estimate: "L"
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

# T14 — Walk the sample points with incremental re-blame, emit progress and assemble the ReportModel

## Place in the sequence

- **Blocked by:** T5 — Classify file types and decide which tree entries are counted, T6 — Resolve each commit to one author by mailmap plus alias list and re…, T9 — Precompute the four chart views and define the ReportModel consumed…, T13 — Declare the pipeline ports and run the fail-closed preflight in the… · **Blocks:** T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Wave:** 4, after its deepest dependency (T9, wave 3).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** a line chart of surviving lines over the repository's history, switchable between monthly and yearly and between file type and author
> **So that** I can see which kinds of code and whose code are growing or shrinking
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

The stateful heart of the run: compute the composition at every sample point exactly and cheaply, then hand the report one finished model.

## Inlined context

> 2. **Incremental, exact history computation** ([ADR-0002](./adr/0002-re-blame-only-paths-touched-since-the-previous-sample-point.md)). Sample points are walked oldest to newest. Only paths that are new, or that a first-parent commit (merges diffed against their first parent) touched since the previous sample point, are blamed again. Every other counted path carries its per-commit line counts over in memory. The figures stay identical to blaming every file at every point, which serves quality goal 1, and the blame work shrinks to roughly "files at the first point + files changed per month", which serves quality goal 3. Nothing is kept between runs; reuse across runs is a lever reserved for roadmap step 6 (spec §1, §11).
>
> — `sad.md §4, choice 2, verbatim` · full text: [sad.md](../sad.md)

> The rule, stated for the implementation:
>
> - The first sample point blames every counted path.
> - At each later point, a path is blamed again when it is counted at this point and either it was not counted at the previous point or it is in the touched set for the interval. Otherwise its counts are carried over.
> - A path that leaves the counted set is dropped from the carried state.
> - Per path, the carried state is a map from commit SHA to line count, not per-line data.
>
> — `adr/0002 §Decision outcome, ADR-0002 rule, verbatim` · full text: [adr/0002](../adr/0002-re-blame-only-paths-touched-since-the-previous-sample-point.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Concurrency | One bounded pool of `git blame` child processes. The default size is the number of available CPUs, overridable by a flag the `api` stage names. Blame output is streamed and reduced to commit → line count as it arrives | `src/git`, `src/pipeline` |
> | Progress / logging | For the whole run, once it has lasted 10 s, a progress line (phase, done/total) is updated at least every 10 s (spec §6), targeting every 5 s. `src/pipeline` emits the progress events on that cadence (unit-tested with a fake clock, ADR-0005), `src/cli` prints them to stderr, and the result path goes to stdout. There is no other logging; `--verbose` adds stacks and phase timings | `src/pipeline`, `src/cli` |
>
> — `sad.md §8, Concurrency, Progress, abridged` · full text: [sad.md](../sad.md)

> | Progress feedback | a progress line updated at least every 10 s during a run longer than 10 s | manual run on a large repository; integration test with a slowed fixture |
>
> — `spec.md §6, Progress NFR, verbatim` · full text: [spec.md](../spec.md)

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | The incremental re-blame equivalence (ADR-0002) misses an edge case, so figures differ from naive blame | Medium | A dedicated equivalence integration test (merges with and without net change, rename, delete-and-re-add, revert, side-branch edits); keep naive per-point blame as a test oracle | Serhii Serdiuk |
>
> — `sad.md §11, equivalence risk, abridged` · full text: [sad.md](../sad.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

> | `lines` | integer ≥ 0 | | blank lines count; carried over in memory between sample points unless the path was touched (ADR-0002) |
>
> — `data-model.md §Entities, line_count.lines, verbatim` · full text: [data-model.md](../data-model.md)

## API contract

> | **stderr** | during the run | Progress, starting once the run has lasted 10 s and refreshed at least every 10 s (target: 5 s) (spec §6). Format: `lcc: <phase> <done>/<total> <unit>[, <done>/<total> <unit>]`. The phases are `reading history`, `resolving authors`, `sampling` (sample points, plus paths blamed at the current point) and `rendering`. On a TTY the line is rewritten in place. Otherwise each update is a new line. The wording of the phases is informative. The `lcc: ` prefix and the `done/total` counts are normative. |
>
> — `contracts/cli.md §5, stderr progress format, verbatim` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-04 — domain invariant

> **Given** any report the tool produced
> **When** the team lead compares the totals of the file-type table, the author table and the overall count, at the checked-out commit or at any sample point in the charts
> **Then** all three totals are the same number, because every surviving line belongs to exactly one author and exactly one file type
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-08 — happy path

> **Given** a clone whose analysed history spans several calendar years
> **When** the team lead opens the line chart in the report
> **Then** the chart shows one point per month from the month of the first commit to the month of the checked-out commit (not the month of the run), the team lead can switch it to one point per year, and can switch its series between file types and authors without regenerating the report
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-10 — happy path

> **Given** a calendar month in which no commit was made on the analysed history
> **When** the team lead views the monthly chart
> **Then** that month still appears and carries the same composition as the last commit before it, so the timeline has no gaps
>
> — `spec.md §5, AC-10, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `runAnalysis(preflightResult, ports, { jobs, clock, progress })` — `src/pipeline/run.ts`
- [ ] Timeline → `selectSamplePoints` (T7); identities → `resolveAuthors` (T6); matcher from patterns (T5)
- [ ] Per point oldest → newest: tree, binary + LFS sets for new/changed paths, counted set (T5); blame set = counted ∧ (not counted before ∨ touched); blame via `GitPort` through a pool of `jobs`; carry the rest; drop leavers
- [ ] Consecutive months sharing one sha reuse the composition without new git calls (AC-10)
- [ ] `composeAt` + `assertTotals` per point (T8); `buildViews` + `buildTables` (T9/T8); count binary exclusions; fill `ReportModel`
- [ ] `createProgress(clock, sink)` — silent for the first 10 s, then an event at least every 5 s with phase + done/total — `src/pipeline/progress.ts`
- [ ] Unit tests with a fake `GitPort` recording which paths were blamed at which point, and a fake clock — `test/unit/pipeline/`

## Edge cases

| Case | Behaviour |
|---|---|
| Path deleted then re-added in a later interval | Re-added path is "not counted before" → blamed |
| Path matched by an ignore pattern at one point only (renamed into `dist/`) | Leaves the counted set → dropped from carried state |
| `--jobs 1` vs `--jobs 16` | Same model (ordering independent of completion order) |
| Run shorter than 10 s | No progress events |
| `GitPort.blame` throws `GIT_FAILED` | Propagates; no model returned |

## Definition of Done

- [ ] `run.test.ts` proves the ADR-0002 blame set per point, carry-over, gap months (AC-10), monthly range (AC-08) and `TOTALS_MISMATCH` propagation (AC-04)
- [ ] `progress.test.ts` proves the 10 s / 5 s cadence with a fake clock
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
