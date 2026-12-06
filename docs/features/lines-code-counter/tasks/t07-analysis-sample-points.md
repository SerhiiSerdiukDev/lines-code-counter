---
id: T7
title: "Select one sample point per UTC month along the first-parent timeline, with no gaps"
layer: "domain"
deps: ["T1"]
blocks: ["T9"]
acs: ["AC-08", "AC-10"]
files_hint: ["src/analysis/samplePoints.ts", "test/unit/analysis/samplePoints.test.ts"]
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

# T7 — Select one sample point per UTC month along the first-parent timeline, with no gaps

## Place in the sequence

- **Blocked by:** T1 — Register every CLI error code with its exit number, the shared valu… · **Blocks:** T9 — Precompute the four chart views and define the ReportModel consumed… · **Wave:** 2, after its deepest dependency (T1, wave 1).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** a line chart of surviving lines over the repository's history, switchable between monthly and yearly and between file type and author
> **So that** I can see which kinds of code and whose code are growing or shrinking
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

Decides which commit stands for each month of the timeline, from the first commit's month to the checked-out commit's month.

## Inlined context

> - Analysed history = the commit the clone currently has checked out, followed back along its first parent; a month belongs to a commit by its commit date in UTC (roadmap «Decisions so far»; easy-depth assumption, owner-accepted in the assumptions ledger 2026-12-05).
>
> — `spec.md §1, analysed history, verbatim` · full text: [spec.md](../spec.md)

>   - Sample point rule: walking back from the checked-out commit along its first parent, a month's sample point is the first commit met whose commit date is on or before that month's end, so out-of-order commit dates cannot reorder the timeline. The checked-out commit is the latest sample point, and the timeline ends in its month, not in the month of the run.
>
> — `spec.md §1, Sample point rule, verbatim` · full text: [spec.md](../spec.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Time | Sample points use each commit's committer date in UTC; a month runs from the first instant of its UTC calendar month to the last. No clock is read in `analysis`, and the report carries no run timestamp | `src/analysis` |
>
> — `sad.md §8, Time, abridged` · full text: [sad.md](../sad.md)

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
> | `commitSha` | `CommitSha` | unique, a first-parent commit | the last first-parent commit of a UTC month, plus the checked-out commit |
> | `monthUtc` | string `YYYY-MM` | | yearly views aggregate from these (ADR-0006) |
> **Invariant:** at every sample point, file-type total = author total = overall total (AC-04, AC-09;
>
> — `data-model.md §Entities, sample_point, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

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

- [ ] Input: first-parent timeline newest → oldest as `{ sha, committerDateUtc }[]` (T11 output shape)
- [ ] `selectSamplePoints(timeline)` → `{ month: "YYYY-MM", sha }[]` oldest → newest; month range from the oldest commit's UTC month to the HEAD commit's UTC month — `src/analysis/samplePoints.ts`
- [ ] For each month: walking back from HEAD, the first commit whose committer date ≤ month end (last instant UTC); HEAD is the last month's point
- [ ] No clock read; pure UTC arithmetic (no `Date` local getters)
- [ ] Unit tests — `test/unit/analysis/samplePoints.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| Month with no commit | Carries the previous month's commit (AC-10) |
| A later first-parent commit with an *earlier* committer date | Does not reorder the timeline: the walk-back rule decides |
| Commit at `2024-01-31T23:30:00-02:00` | Belongs to February (UTC) |
| Single commit repository | One sample point |
| Run in 2026, HEAD in 2024-03 | Timeline ends 2024-03 |

## Definition of Done

- [ ] `samplePoints.test.ts` proves AC-08 month range, AC-10 gap fill and the out-of-order date rule
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
