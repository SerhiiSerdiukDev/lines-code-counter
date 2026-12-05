---
id: T18
title: "Assemble the report document and write it atomically with the output adapter"
layer: "infra"
deps: ["T16", "T17"]
blocks: ["T19"]
acs: ["AC-02", "AC-02b", "AC-02c", "AC-19"]
files_hint: ["src/report/render.ts", "src/report/output.ts", "test/unit/report/render.test.ts", "test/integration/report/output.test.ts"]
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

# T18 — Assemble the report document and write it atomically with the output adapter

## Place in the sequence

- **Blocked by:** T16 — Render the composition tables, the ignore patterns in effect, the b…, T17 — Inline Chart.js and render the line and stacked-column charts with … · **Blocks:** T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Wave:** 6, after its deepest dependency (T16, wave 5).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** to run one command against a local clone and get one report file
> **So that** I can open it in a browser, offline, and see what the codebase is made of
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

The one write the tool performs: the complete report or nothing, never touching an existing report on failure.

## Inlined context

> | Concept | Convention | Where defined |
> |---|---|---|
> | Report write | Render completely in memory, write a temporary file in the target folder, rename it over the target; on any failure remove the temporary file and leave the target untouched (AC-02, AC-02b) | `src/report` |
> | Temporary files | Two kinds, never inside the analysed repository: one empty temporary folder in the operating system's temporary directory, used as the empty work tree for the identity pass (ADR-0003) and the binary check, created once per run; and the report's temporary file next to the target. Both are removed when the run ends, on success or failure | `src/git`, `src/report` |
>
> — `sad.md §8, Report write, Temporary files, abridged` · full text: [sad.md](../sad.md)

> | Guarantee | Contract | Origin |
> |---|---|---|
> | One write | The only file left behind is the report. While running, `lcc` also creates one empty temporary folder in the OS temp directory and one temporary file beside the target. Both are removed on success, on failure and on interrupt (best effort on `SIGINT`/`SIGTERM`). | sad.md §7, §8 Temporary files |
> | Atomic replace | The report is rendered completely in memory, written to a temporary file in the target folder, then renamed over the target. A failed or interrupted run never leaves a partial report. | AC-02, AC-02b |
>
> — `contracts/cli.md §8, One write, Atomic replace, abridged` · full text: [cli.md](../contracts/cli.md)

> | Report size | ≤ 5 MB for 72 monthly sample points × 100 authors × 50 file types | generation test on synthetic aggregates of that size |
>
> — `spec.md §6, Report size NFR, verbatim` · full text: [spec.md](../spec.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

> | Artifact | Direction | Format | Owner of the shape | Lifetime |
> |---|---|---|---|---|
> | Report file | the only write, atomic (temp file + rename), outside the repository | one self-contained HTML file with an embedded `<script type="application/json">` report model ([ADR-0006](./adr/0006-precompute-every-chart-view-in-the-analysis-core.md), repo ADR-0004) | `src/analysis` (model) → `src/report` (rendering) | overwritten on each run |
> | Report temp file | created next to the target, renamed or removed | HTML | `src/report` | one run |
>
> — `data-model.md §At-rest data, Report file, Report temp file, abridged` · full text: [data-model.md](../data-model.md)

## API contract

> | Exit | `ErrorCode` (repo form) | Neutral id | Raised when | Message template (after `lcc: `) | AC / flow |
> |---|---|---|---|---|---|
> | 10 | `OUTPUT_INSIDE_REPO` | `output.inside_repository` | The report path (default or `--output`) is inside the repository's working tree or its git directory | `<output path> is inside the analysed repository <root>; lcc never writes into it. Choose a location outside it with --output` | AC-02c, US-08 flow |
> | 11 | `PERMISSION_DENIED` | `fs.permission_denied` | The clone cannot be read, or the output folder cannot be written (no permission, or it does not exist), with the team lead's own permissions | `cannot <read\|write> <path>: <reason>` | AC-19, US-08 flow |
>
> — `contracts/cli.md §6, OUTPUT_INSIDE_REPO, PERMISSION_DENIED, abridged` · full text: [cli.md](../contracts/cli.md)

> | Stream | When | Content |
> |---|---|---|
> | **stdout** | success | Exactly one line: the absolute path of the report file (AC-01). It is easy to use in scripts: `open "$(lcc ~/code/web-app)"`. |
> | **stderr** | success | One final line: `lcc: report written` or `lcc: report written, replaced the existing file` (AC-02) |
>
> — `contracts/cli.md §5, stdout path, replaced line, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-02 — happy path

> **Given** a report file already exists at the output location the team lead chose
> **When** the team lead runs the tool again with the same output location
> **Then** the tool replaces that file with the new report and says it did so
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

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

### AC-19 — authorization

> **Given** a team lead who cannot read the clone, or cannot write to the chosen output location, with their own permissions on this machine
> **When** the team lead runs the tool
> **Then** the tool stops, names the location it was not allowed to read or write, and writes no partial report; it never asks for, stores or uses any other credentials than the team lead's own
>
> — `spec.md §5, AC-19, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `renderReport(model): string` — composes T15 shell + T16 tables + T17 charts — `src/report/render.ts`
- [ ] Output adapter implementing `OutputPort` structurally: `isDirectory`, `realpath`, `probeWritable(folder)` (missing / `EACCES` → `PERMISSION_DENIED` `cannot write <path>: <reason>`), `writeAtomic(target, html)` → `{ replaced }` — temp file `.<name>.<pid>.tmp` in the target folder, `rename` over the target, unlink temp on any failure — `src/report/output.ts`
- [ ] Size test: synthetic model 72 periods × 100 authors × 50 file types renders ≤ 5 MB — `test/unit/report/render.test.ts`
- [ ] Integration tests in a temp folder: replace reports `replaced: true`; a forced write failure leaves the existing file byte-identical and no temp file — `test/integration/report/output.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| Target exists as a directory | Handled by T4/T13 (writes `<repo-name>-lcc.html` inside) |
| Rename fails (cross-device impossible — same folder) | Temp removed, `PERMISSION_DENIED`/internal error, target untouched |
| Run interrupted between write and rename | Temp removed best-effort on `SIGINT`/`SIGTERM` (T19 hooks it) |
| Read-only target file in a writable folder | Rename replaces it on POSIX; pin the observed behaviour with a test |

## Definition of Done

- [ ] `render.test.ts` proves the ≤ 5 MB size NFR
- [ ] `output.test.ts` proves AC-02 (replaced flag), AC-02b (existing file unchanged on failure, no temp left) and AC-19 (unwritable folder named)
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
