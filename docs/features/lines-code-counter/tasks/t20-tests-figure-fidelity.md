---
id: T20
title: "Prove figure fidelity end to end: incremental equals naive blame, hostile config, mailmap and alias cases, determinism"
layer: "tests"
deps: ["T19"]
blocks: []
acs: ["AC-04", "AC-13", "AC-14", "AC-15b", "AC-21"]
files_hint: ["test/integration/fidelity/", "test/helpers/fixtures.ts"]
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

# T20 — Prove figure fidelity end to end: incremental equals naive blame, hostile config, mailmap and alias cases, determinism

## Place in the sequence

- **Blocked by:** T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Blocks:** none · **Wave:** 8, after its deepest dependency (T19, wave 7).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** one person's several names and email addresses counted as one author
> **So that** one person's code is not split across several rows
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

The end-to-end evidence that every figure in the report is the one plain `git blame` would give, whoever runs it.

## Inlined context

> **QG-1. Trustworthy figures**
> - **When:** the built CLI runs against a scripted fixture repository with known authors and dates, containing merges, a rename, a delete-and-re-add and a revert. It runs once without and once with a hostile personal version-control configuration.
> - **Then:** «100% match: per-file line counts at a commit equal the version-control tool's plain last-changer attribution for that file and commit (no whitespace-ignoring, no moved/copied-line detection, the analysed repository's own settings only)»; both runs give identical figures. And «file-type total = author total = overall total at the checked-out commit and at every sample point, 100% of reports».
> - **How verify:** integration test on the fixture with and without the hostile configuration (spec §6). An equivalence integration test compares the incremental walk with naive per-point blame on the same fixture (ADR-0002). An identity integration test uses a dirty working-folder `.mailmap` and an alias-list override (ADR-0003). Unit tests cover the aggregation and views, and the in-run totals check fails the run on a mismatch.
>
> — `sad.md §10, QG-1, verbatim` · full text: [sad.md](../sad.md)

> | Aspect | Target | Measurement |
> |---|---|---|
> | Attribution accuracy | 100% match: per-file line counts at a commit equal the version-control tool's plain last-changer attribution for that file and commit (no whitespace-ignoring, no moved/copied-line detection, the analysed repository's own settings only) | integration test on a scripted fixture repository with known authors and dates, run once with and once without a hostile personal version-control configuration; both runs give identical figures |
> | Consistency of totals | file-type total = author total = overall total at the checked-out commit and at every sample point, 100% of reports | unit test on the aggregation, plus a check inside the report generation that fails the run on a mismatch |
>
> — `spec.md §6, Attribution accuracy, Consistency of totals, abridged` · full text: [spec.md](../spec.md)

> | Guarantee | Contract | Origin |
> |---|---|---|
> | Deterministic | The same clone at the same commit, with the same options, gives a byte-identical report. The report has no run timestamp, uses no locale-dependent number formatting, and orders ties by key ascending. | sad.md §4 choice 6, §8 Determinism, §11 accepted debt |
> | `--jobs` is figure-neutral | Any `--jobs` value gives the same report | sad.md §8 Concurrency |
>
> — `contracts/cli.md §8, Deterministic, --jobs figure-neutral, abridged` · full text: [cli.md](../contracts/cli.md)

> No seeds and no migration fixtures. Tests follow the repo's existing patterns (CLAUDE.md §Tests):
>
> - `createTempRepo()` in `test/helpers/tempRepo.ts` builds a real temp git repo with fixed
>   `GIT_AUTHOR_*` / `GIT_COMMITTER_*` and isolated git config. Its default identity is
>   `Test Author <author@example.test>` and already follows the PII guard.
> - Unit tests for `analysis` pass plain data literals shaped like the entities above. Use only
>   `*@example.test` addresses and `Test User`-style names.
>
> — `data-model.md §Test fixtures, fixture conventions, verbatim` · full text: [data-model.md](../data-model.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-04 — domain invariant

> **Given** any report the tool produced
> **When** the team lead compares the totals of the file-type table, the author table and the overall count, at the checked-out commit or at any sample point in the charts
> **Then** all three totals are the same number, because every surviving line belongs to exactly one author and exactly one file type
>
> — `spec.md §5, AC-04, verbatim` · full text: [spec.md](../spec.md)

### AC-13 — cross-context

> **Given** an analysed repository whose own mailmap says two email addresses belong to one person
> **When** the team lead runs the tool
> **Then** that person appears as one author row and one chart series carrying the lines of both addresses, without the team lead configuring anything
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

### AC-14 — cross-context

> **Given** a team lead whose alias list in their configuration file says that two email addresses belong to one person, and the analysed repository has no mailmap entry for them
> **When** the team lead runs the tool
> **Then** that person appears as one author in every table and chart, under the name the alias list gives, and the analysed repository is left unchanged
>
> — `spec.md §5, AC-14, verbatim` · full text: [spec.md](../spec.md)

### AC-15b — cross-context

> **Given** an analysed repository whose own mailmap assigns an email address to one person, and the team lead's alias list assigns the same address to a different person
> **When** the team lead runs the tool
> **Then** the alias list wins: the address's lines are counted for the person the alias list names, and the report notes that the alias list overrode the repository's own mapping for that address
>
> — `spec.md §5, AC-15b, verbatim` · full text: [spec.md](../spec.md)

### AC-21 — domain invariant

> **Given** an analysed repository with a known state before the run, including uncommitted changes in its working folder
> **When** the tool finishes, successfully or not
> **Then** the analysed repository's branches, checked-out files, uncommitted changes and configuration are exactly as before, and the report describes committed history only
>
> — `spec.md §5, AC-21, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Fixture builder: multi-year history with merges (with and without net change), rename, delete-and-re-add, revert, side-branch edits, a committed `.mailmap`, plus a config file with aliases — `test/helpers/fixtures.ts`
- [ ] Oracle: naive per-point `git blame` of every counted file → compare per-file counts with the report data block at every sample point (read `#lcc-data` + tables)
- [ ] Hostile personal config (`GIT_CONFIG_GLOBAL` pointing at a file with e.g. `blame.ignoreRevsFile`, `diff.renames=copies`, `core.ignoreCase=true`, `mailmap.file`) → byte-identical report
- [ ] Dirty working-folder `.mailmap` and `.gitattributes` → byte-identical report (AC-21)
- [ ] Mailmap-only merge (AC-13), alias-only merge (AC-14), alias override listed (AC-15b)
- [ ] Two runs and `--jobs 1` vs `--jobs 8` → byte-identical files

## Edge cases

| Case | Behaviour |
|---|---|
| Fixture git version lacks a flag | Skip with a clear reason only if below `MIN_GIT_VERSION`; otherwise fail |
| Test machine has its own global git config | Fixture creation stays isolated via `tempRepo` env |

## Definition of Done

- [ ] the fidelity suite under `test/integration/fidelity/` passes and covers each listed AC
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
