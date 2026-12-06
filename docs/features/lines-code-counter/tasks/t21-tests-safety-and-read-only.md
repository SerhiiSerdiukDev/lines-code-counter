---
id: T21
title: "Prove the run is safe: repository unchanged on every path, existing report kept on failure, offline and injection-proof output"
layer: "tests"
deps: ["T19"]
blocks: []
acs: ["AC-01", "AC-02b", "AC-02c", "AC-07", "AC-15", "AC-16b", "AC-19", "AC-21"]
files_hint: ["test/integration/safety/", "test/helpers/repoState.ts"]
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

# T21 — Prove the run is safe: repository unchanged on every path, existing report kept on failure, offline and injection-proof output

## Place in the sequence

- **Blocked by:** T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Blocks:** none · **Wave:** 8, after its deepest dependency (T19, wave 7).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** to run one command against a local clone and get one report file
> **So that** I can open it in a browser, offline, and see what the codebase is made of
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

The end-to-end evidence that running the tool cannot damage the clone or an earlier report, and that the report is safe to open.

## Inlined context

> **QG-2. Safe to run and to open**
> - **When:** the CLI runs against a fixture clone with uncommitted changes, on success and on each failure path. The written report is then opened. The fixture's paths, author names and commit messages contain markup and script.
> - **Then:** «0 changes to the analysed repository's refs, working folder and configuration per run». «0 resources loaded from outside the report file when it is opened». The repository-derived markup is shown as plain text and nothing from it runs.
> - **How verify:** an integration test compares the repository state before and after each run (spec §6). An automated check asserts that the written report references no external address and carries the content security policy. A browser-level test opens the injection fixture's report and asserts the text renders literally and no injected script ran. Before each release, the report is opened manually with the network disabled (spec §6).
>
> — `sad.md §10, QG-2, verbatim` · full text: [sad.md](../sad.md)

> | Aspect | Target | Measurement |
> |---|---|---|
> | Offline report | 0 resources loaded from outside the report file when it is opened | automated check that the written report references no external address; manual open with network disabled before each release |
> | Read-only to the analysed repository | 0 changes to the analysed repository's refs, working folder and configuration per run | integration test compares the repository state before and after a run, on success and on each failure path |
>
> — `spec.md §6, Offline report, Read-only, abridged` · full text: [spec.md](../spec.md)

> - **Abuse cases:**
>   - Markup or script injected through file paths, author names or commit text in the analysed repository: everything taken from the repository is shown as plain text in the report and never runs.
>   - Report passed outside the team: the report states on its first screen that it contains contributor names and email addresses and is meant for internal use.
>   - Report used to rank or judge developers: the composition framing in AC-16 appears next to every per-author table and chart.
>   - A hostile repository trying to make the tool run its content: the tool only reads history and file contents; it never runs hooks, scripts or other content from the analysed repository.
>
> — `spec.md §6.1, Abuse cases, verbatim` · full text: [spec.md](../spec.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> Every non-zero exit has these guarantees: no report is written, any existing file at the output path
> is left byte-for-byte unchanged (AC-02b), the temporary file and the temporary folder are removed,
> and the analysed repository is unchanged (AC-21).
>
> — `contracts/cli.md §6, non-zero exit guarantees, verbatim` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-01 — happy path

> **Given** a team lead has a complete local clone of a repository with history
> **When** the team lead runs the tool against that clone
> **Then** the tool writes one report file (in the folder the tool was run from, unless the team lead chose another location), tells the team lead where it was written, and the report opens in a browser with no network connection and shows the composition tables and both over-time charts
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-02b — error

> **Given** a report file already exists at the chosen output location
> **When** a run of the tool fails for any reason
> **Then** the existing file at that location is left exactly as it was
>
> — `spec.md §5, AC-02b, verbatim` · full text: [spec.md](../spec.md)

### AC-02c — domain invariant

> **Given** a team lead who chooses an output location inside the analysed repository, or runs the tool from inside it without choosing one
> **When** the team lead runs the tool
> **Then** the tool stops before analysing, explains that it never writes into the analysed repository and asks for an output location outside it, and writes no report
>
> — `spec.md §5, AC-02c, verbatim` · full text: [spec.md](../spec.md)

### AC-15 — error

> **Given** an alias list that maps the same email address to two different people
> **When** the team lead runs the tool
> **Then** the tool stops before analysing anything, names the conflicting address and both people it was mapped to, and writes no report
>
> — `spec.md §5, AC-15, verbatim` · full text: [spec.md](../spec.md)

### AC-16b — happy path

> **Given** an analysed repository whose file paths, author names or commit text contain markup or script
> **When** the team lead opens the report
> **Then** that content is shown as plain text exactly as written and nothing from the analysed repository runs in the browser
>
> — `spec.md §5, AC-16b, verbatim` · full text: [spec.md](../spec.md)

### AC-19 — authorization

> **Given** a team lead who cannot read the clone, or cannot write to the chosen output location, with their own permissions on this machine
> **When** the team lead runs the tool
> **Then** the tool stops, names the location it was not allowed to read or write, and writes no partial report; it never asks for, stores or uses any other credentials than the team lead's own
>
> — `spec.md §5, AC-19, verbatim` · full text: [spec.md](../spec.md)

### AC-21 — domain invariant

> **Given** an analysed repository with a known state before the run, including uncommitted changes in its working folder
> **When** the tool finishes, successfully or not
> **Then** the analysed repository's branches, checked-out files, uncommitted changes and configuration are exactly as before, and the report describes committed history only
>
> — `spec.md §5, AC-21, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `snapshotRepoState(dir)`: `for-each-ref`, `HEAD`, `status --porcelain=v2 --ignored -z`, hashes of `.git/config`, `.git/index` and every working file — `test/helpers/repoState.ts`
- [ ] Fixture with uncommitted changes; compare state before/after on success and on each failure path (bad pattern, alias conflict, output inside repo, unwritable output, a removed blob forcing `GIT_FAILED` mid-analysis)
- [ ] AC-02b: an existing report at the target is byte-identical after each failing run; no temp file left
- [ ] Offline: the written report has no `http:`, `https:`, protocol-relative `//`, `src=`/`href=` to an external resource; CSP meta present
- [ ] Injection fixture: path, author name and commit message carrying `<script>`, `</script>`, `<img onerror>` and U+2028 → literal text in the HTML, escaped in JSON
- [ ] AC-19: `chmod 000` output folder → exit 11 naming it (skip when root)

## Edge cases

| Case | Behaviour |
|---|---|
| Running the suite as root | Permission cases skip with a reason; others still run |
| `git status` itself refreshing the index stat cache | Take the snapshot with `GIT_OPTIONAL_LOCKS=0` so the check does not mutate what it measures |

## Definition of Done

- [ ] the safety suite under `test/integration/safety/` passes and covers each listed AC
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
