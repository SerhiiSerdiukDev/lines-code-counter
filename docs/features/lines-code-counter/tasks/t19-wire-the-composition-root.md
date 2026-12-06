---
id: T19
title: "Wire main.ts: adapters, preflight, run, progress printing, result lines and docs for src/pipeline"
layer: "wiring"
deps: ["T4", "T10", "T11", "T12", "T14", "T18"]
blocks: ["T20", "T21", "T22"]
acs: ["AC-01", "AC-02", "AC-02c", "AC-17b", "AC-20"]
files_hint: ["src/cli/main.ts", "src/cli/progressPrinter.ts", "src/cli/index.ts", "src/config/index.ts", "src/git/index.ts", "src/analysis/index.ts", "src/report/index.ts", "src/pipeline/index.ts", "test/integration/cli.run.test.ts", "test/integration/cli.smoke.test.ts", "CLAUDE.md", "docs/architecture-map.md"]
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

# T19 — Wire main.ts: adapters, preflight, run, progress printing, result lines and docs for src/pipeline

## Place in the sequence

- **Blocked by:** T4 — Parse the lcc command line into RunOptions, resolve the report path…, T10 — Build the isolated git process runner and the preflight probes for …, T11 — Read the first-parent timeline, the mailmap-pinned identity pass an…, T12 — List tree entries, detect binary and LFS-pointer files, and stream …, T14 — Walk the sample points with incremental re-blame, emit progress and…, T18 — Assemble the report document and write it atomically with the outpu… · **Blocks:** T20 — Prove figure fidelity end to end: incremental equals naive blame, h…, T21 — Prove the run is safe: repository unchanged on every path, existing…, T22 — Open the generated report in a headless browser and prove the switc… · **Wave:** 7, after its deepest dependency (T18, wave 6).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** to run one command against a local clone and get one report file
> **So that** I can open it in a browser, offline, and see what the codebase is made of
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

Turns the tested parts into the `lcc` command a team lead actually runs.

## Inlined context

> The style is the repo's pipeline with light ports and adapters (repo ADR-0002), extended by one application-layer module, `src/pipeline/` ([ADR-0005](./adr/0005-orchestrate-the-run-in-an-application-layer-pipeline-module.md)). `src/cli/main.ts` stays the only composition root. It parses arguments, reads the configuration file's bytes, creates the git adapter and the output adapter, and passes them to the pipeline as arguments. The pipeline runs the preflight and then the sample-point walk with incremental re-blame (ADR-0002). It drives `git` only through the port interfaces it declares, and turns adapter results into calls to the pure `analysis` core. `analysis` builds the composition at every sample point and the finished chart views ([ADR-0006](./adr/0006-precompute-every-chart-view-in-the-analysis-core.md)). `report` turns that model into one escaped HTML document and writes it atomically. Dependencies point inward. `analysis` and `config` import only `shared`. `pipeline` imports `analysis`, `config` and `shared`, and declares the ports that `git` and `report` satisfy structurally. Only `cli` imports adapters.
>
> — `sad.md §5, composition root, verbatim` · full text: [sad.md](../sad.md)

> - **Errors:** throw `new AppError(code, message)` from `src/shared/errors.ts`; add new codes to
>   `ErrorCode` and the `EXIT_CODES` map. `run()` in `src/cli/main.ts` catches it, prints **one**
>   stderr line (`lcc: …`) and returns the mapped exit code. Anything else is an internal error
>   (exit 1); its stack is printed only with `--verbose`. `run()` never calls `process.exit`.
>
> — `CLAUDE.md §Conventions, Errors, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

> | Stream | When | Content |
> |---|---|---|
> | **stdout** | success | Exactly one line: the absolute path of the report file (AC-01). It is easy to use in scripts: `open "$(lcc ~/code/web-app)"`. |
> | **stdout** | `--help` / `--version` | The help text / the version, then exit 0 |
> | **stdout** | failure | Nothing |
> | **stderr** | during the run | Progress, starting once the run has lasted 10 s and refreshed at least every 10 s (target: 5 s) (spec §6). Format: `lcc: <phase> <done>/<total> <unit>[, <done>/<total> <unit>]`. The phases are `reading history`, `resolving authors`, `sampling` (sample points, plus paths blamed at the current point) and `rendering`. On a TTY the line is rewritten in place. Otherwise each update is a new line. The wording of the phases is informative. The `lcc: ` prefix and the `done/total` counts are normative. |
> | **stderr** | success | One final line: `lcc: report written` or `lcc: report written, replaced the existing file` (AC-02) |
> | **stderr** | `--verbose`, success | Per-phase timings, one line each: `lcc: timing <phase> <ms> ms` |
> | **stderr** | failure | **Exactly one** line `lcc: <message>` (§6). With `--verbose`, an unexpected (internal) error also prints its stack. |
>
> — `contracts/cli.md §5, Output streams, verbatim` · full text: [cli.md](../contracts/cli.md)

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Brownfield drift: `docs/architecture-map.md` (reflects `58d6c77`, before the scaffold) and `CLAUDE.md` do not list `src/pipeline` | Low | Update both when ADR-0005 is implemented; re-run `/sdd:survey` after the first feature lands | Serhii Serdiuk |
>
> — `sad.md §11, docs drift, abridged` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> | Argument / option | Short | Value | Default | Repeatable | Validation (failure → error code) | Origin |
> |---|---|---|---|---|---|---|
> | `<repo>` | — | path to a folder | — (required) | no | Exactly one positional is required (`USAGE`). The folder must exist and belong to a non-bare clone with commits (`NOT_A_CLONE`). It must be readable (`PERMISSION_DENIED`). A subfolder or a linked working copy resolves to its repository root (AC-17b). | US-01, AC-01, AC-17, AC-17b |
> | `--output <path>` | `-o` | file path, or an existing folder | `./<repo-name>-lcc.html` | no | When `<path>` is an existing folder, the file `<repo-name>-lcc.html` is written inside it. Otherwise `<path>` is the report file itself. Its folder must exist and be writable (`PERMISSION_DENIED`), and must not be inside the analysed repository (`OUTPUT_INSIDE_REPO`). An existing file there is replaced atomically (AC-02). | AC-01, AC-02, AC-02b, AC-02c, AC-19 |
> | `--verbose` | — | flag | off | no | — Prints per-phase timings at the end of the run, and the stack of an unexpected error. | sad.md §7, CLAUDE.md §Conventions |
>
> — `contracts/cli.md §3, repo, output, verbose, abridged` · full text: [cli.md](../contracts/cli.md)

> | Guarantee | Contract | Origin |
> |---|---|---|
> | One write | The only file left behind is the report. While running, `lcc` also creates one empty temporary folder in the OS temp directory and one temporary file beside the target. Both are removed on success, on failure and on interrupt (best effort on `SIGINT`/`SIGTERM`). | sad.md §7, §8 Temporary files |
>
> — `contracts/cli.md §8, cleanup on interrupt, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-01 — happy path

> **Given** a team lead has a complete local clone of a repository with history
> **When** the team lead runs the tool against that clone
> **Then** the tool writes one report file (in the folder the tool was run from, unless the team lead chose another location), tells the team lead where it was written, and the report opens in a browser with no network connection and shows the composition tables and both over-time charts
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-02 — happy path

> **Given** a report file already exists at the output location the team lead chose
> **When** the team lead runs the tool again with the same output location
> **Then** the tool replaces that file with the new report and says it did so
>
> — `spec.md §5, AC-02, verbatim` · full text: [spec.md](../spec.md)

### AC-02c — domain invariant

> **Given** a team lead who chooses an output location inside the analysed repository, or runs the tool from inside it without choosing one
> **When** the team lead runs the tool
> **Then** the tool stops before analysing, explains that it never writes into the analysed repository and asks for an output location outside it, and writes no report
>
> — `spec.md §5, AC-02c, verbatim` · full text: [spec.md](../spec.md)

### AC-17b — happy path

> **Given** a team lead who points the tool at a subfolder of a clone, or at a linked working copy of a clone
> **When** the team lead runs the tool
> **Then** the tool analyses the whole repository that folder belongs to, and the report states which repository root it analysed
>
> — `spec.md §5, AC-17b, verbatim` · full text: [spec.md](../spec.md)

### AC-20 — error

> **Given** a machine on which the version-control tool the analysis relies on is not installed or not reachable
> **When** the team lead runs the tool
> **Then** the tool stops at once and tells the team lead that this tool must be installed and reachable, and writes no report
>
> — `spec.md §5, AC-20, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `run(argv, io)`: parse (T4) → help/version → read config bytes (T4) → build git adapter (T10–T12, empty work tree from T11) and output adapter (T18) → `preflight` (T13) → `runAnalysis` (T14) → `renderReport` → `writeAtomic` — `src/cli/main.ts`
- [ ] Assigning the concrete adapters to `GitPort` / `OutputPort` is the compile-time port check
- [ ] stdout: absolute report path; stderr: `lcc: report written[, replaced the existing file]`; `--verbose` timings; the `run()` catch block unchanged in spirit (one line, mapped exit code, stack only with `--verbose`)
- [ ] Progress printer: rewrite in place on a TTY, new line otherwise — `src/cli/progressPrinter.ts`
- [ ] Remove the empty work tree and any temp file in `finally` and on `SIGINT`/`SIGTERM` (best effort)
- [ ] Re-export each module's public functions from its `index.ts` barrel
- [ ] Integration tests on the built CLI (`cliEntry`) against temp repos: happy path, re-run replace, subfolder, git off PATH — `test/integration/cli.run.test.ts`; update `cli.smoke.test.ts` for the new usage line
- [ ] Add `src/pipeline/` to the module table and dependency direction in `CLAUDE.md` and `docs/architecture-map.md` (sad §11)

## Edge cases

| Case | Behaviour |
|---|---|
| `lcc` with no arguments | `USAGE` (exit 2), no longer prints usage with exit 0 — update the smoke test |
| stdout is piped | Exactly one line on stdout; progress never goes to stdout |
| Unexpected exception | `lcc: internal error: …`, exit 1, stack only with `--verbose` |

## Definition of Done

- [ ] `cli.run.test.ts` proves AC-01 (path on stdout, file exists), AC-02 (replace message), AC-17b (subfolder → root named in the report), AC-20 (git off PATH → exit 6)
- [ ] `npm run build` then `node dist/cli/main.js` works end to end on a temp repo
- [ ] CLAUDE.md + architecture map list `src/pipeline`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
