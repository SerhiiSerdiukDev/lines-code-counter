---
id: T13
title: "Declare the pipeline ports and run the fail-closed preflight in the fixed order"
layer: "app"
deps: ["T2", "T3", "T4"]
blocks: ["T14"]
acs: ["AC-02c", "AC-07", "AC-18", "AC-19"]
files_hint: ["src/pipeline/ports.ts", "src/pipeline/preflight.ts", "test/unit/pipeline/preflight.test.ts"]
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

# T13 — Declare the pipeline ports and run the fail-closed preflight in the fixed order

## Place in the sequence

- **Blocked by:** T2 — Parse and shape-validate the JSON configuration file and reject ali…, T3 — Define the default noise patterns, validate ignore patterns and mer…, T4 — Parse the lcc command line into RunOptions, resolve the report path… · **Blocks:** T14 — Walk the sample points with incremental re-blame, emit progress and… · **Wave:** 3, after its deepest dependency (T2, wave 2).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** the tool to stop with a plain explanation when the path, the clone, my options or my environment are not usable
> **So that** I can fix the cause instead of getting a wrong or partial report
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

One function decides, before any history is read, whether this run may proceed — and the first failure is the only message.

## Inlined context

> **Chosen:** option 1. It keeps `cli` a thin driving port and composition root. It gives the stateful orchestration its own testable home: unit tests drive it with a fake git port, and integration tests cover the real adapters. It extends repo ADR-0002 without contradicting it, because dependencies still point inward and `analysis` stays pure.
>
> — `adr/0005 §Decision outcome, ADR-0005, verbatim` · full text: [adr/0005](../adr/0005-orchestrate-the-run-in-an-application-layer-pipeline-module.md)

> 5. **Fail closed before analysing, write atomically after.** All input checks run in a preflight before any history is read. They cover: `git` reachable; folder inside a non-bare clone with commits; clone neither shallow nor partial; configuration file and patterns valid; alias list conflict-free; output location outside the repository and writable. Any failure stops with one message and writes nothing (AC-02c, AC-07, AC-15, AC-17–AC-20, AC-22). The report is rendered completely in memory, written to a temporary file next to the target, and renamed over it, so a failed run never touches an existing report (AC-02b).
>
> — `sad.md §4, choice 5, verbatim` · full text: [sad.md](../sad.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Fail-closed order | Preflight runs before any history is read, cheapest first: arguments → configuration file → ignore patterns and alias list → `git` reachable → `git` version at least the supported minimum → repository root, bare, empty, shallow, partial → output location outside the repository and writable. The first failure stops the run | `src/pipeline` (ADR-0005), §4 choice 5 |
>
> — `sad.md §8, Fail-closed order, abridged` · full text: [sad.md](../sad.md)

> Dependencies point inward. `analysis` and `config` import only `shared`. `pipeline` imports `analysis`, `config` and `shared`, and declares the ports that `git` and `report` satisfy structurally. Only `cli` imports adapters.
>
> — `sad.md §5, dependency direction, abridged` · full text: [sad.md](../sad.md)

> ├── pipeline/   ports (GitPort, OutputPort, ProgressSink), preflight (fail-closed checks in order),
> │               run (sample-point walk, touched-path re-blame, bounded blame concurrency, progress events)
>
> — `sad.md §5, pipeline module, abridged` · full text: [sad.md](../sad.md)

Adapters satisfy the ports **structurally** — T10–T12 and T18 do not import `ports.ts`; the compile check happens in T19. Unit tests use fakes only.

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> The preflight runs before any history is read, cheapest check first. The **first** failure stops the
> run (sad.md §4 choice 5, §8 Fail-closed order; ADR-0005).
>
> | # | Check | Error code |
> |---|---|---|
> | 1 | Arguments parse; exactly one `<repo>`; `--jobs` valid | `USAGE` |
> | 2 | `--config` file read and shape-validated (§4.1) | `CONFIG_INVALID` |
> | 3 | All ignore patterns pass §4.3 (configuration file first, then the command line) | `IGNORE_PATTERN_INVALID` |
> | 4 | Alias list has no address in two entries | `ALIAS_CONFLICT` |
> | 5 | `git` reachable | `GIT_MISSING` |
> | 6 | `git` version ≥ minimum | `GIT_TOO_OLD` |
> | 7 | `<repo>` exists, is readable and resolves to a non-bare repository root with commits | `NOT_A_CLONE` · `PERMISSION_DENIED` |
> | 8 | Clone is neither shallow nor partial | `INCOMPLETE_CLONE` |
> | 9 | Report path resolved (needs `<repo-name>`), outside the working tree and the git directory | `OUTPUT_INSIDE_REPO` |
> | 10 | Report folder exists and is writable | `PERMISSION_DENIED` |
>
> — `contracts/cli.md §7, Preflight order, verbatim` · full text: [cli.md](../contracts/cli.md)

> | Exit | `ErrorCode` (repo form) | Neutral id | Raised when | Message template (after `lcc: `) | AC / flow |
> |---|---|---|---|---|---|
> | 10 | `OUTPUT_INSIDE_REPO` | `output.inside_repository` | The report path (default or `--output`) is inside the repository's working tree or its git directory | `<output path> is inside the analysed repository <root>; lcc never writes into it. Choose a location outside it with --output` | AC-02c, US-08 flow |
> | 11 | `PERMISSION_DENIED` | `fs.permission_denied` | The clone cannot be read, or the output folder cannot be written (no permission, or it does not exist), with the team lead's own permissions | `cannot <read\|write> <path>: <reason>` | AC-19, US-08 flow |
>
> — `contracts/cli.md §6, OUTPUT_INSIDE_REPO, PERMISSION_DENIED, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-02c — domain invariant

> **Given** a team lead who chooses an output location inside the analysed repository, or runs the tool from inside it without choosing one
> **When** the team lead runs the tool
> **Then** the tool stops before analysing, explains that it never writes into the analysed repository and asks for an output location outside it, and writes no report
>
> — `spec.md §5, AC-02c, verbatim` · full text: [spec.md](../spec.md)

### AC-18 — domain invariant

> **Given** a clone whose history has been cut short (a shallow clone), or whose file contents were only partly downloaded (a partial clone), so that analysing it would need the network
> **When** the team lead runs the tool
> **Then** the tool stops before analysing, explains that the analysis needs the complete history and file contents locally and how to complete the clone, and writes no report, rather than producing charts that silently start late
>
> — `spec.md §5, AC-18, verbatim` · full text: [spec.md](../spec.md)

### AC-19 — authorization

> **Given** a team lead who cannot read the clone, or cannot write to the chosen output location, with their own permissions on this machine
> **When** the team lead runs the tool
> **Then** the tool stops, names the location it was not allowed to read or write, and writes no partial report; it never asks for, stores or uses any other credentials than the team lead's own
>
> — `spec.md §5, AC-19, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `GitPort` (version, repository probe, timeline, identities, touched paths, tree, binary, LFS, blame), `OutputPort` (`isDirectory`, `realpath`, `probeWritable`, `writeAtomic`), `ProgressSink`, `Clock` — `src/pipeline/ports.ts`
- [ ] `preflight(options, configText | undefined, ports)` runs cli.md §7 rows 2–10 in order (row 1 is the CLI's) and returns `{ config, patterns, aliases, repo, reportPath }` — `src/pipeline/preflight.ts`
- [ ] Row 9: resolve the report path (T4 `resolveReportPath`), realpath its folder, `OUTPUT_INSIDE_REPO` when it is inside `root`, `gitDir` or `commonDir`
- [ ] Unit tests with fake ports: each row fails in turn → its code, and **no later port method is called** — `test/unit/pipeline/preflight.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| Default output while cwd is inside the repo | `OUTPUT_INSIDE_REPO` (AC-02c, cli.md §10.3) |
| `--output` inside `.git/` | `OUTPUT_INSIDE_REPO` |
| Output folder via a symlink that resolves into the repo | `OUTPUT_INSIDE_REPO` (realpath both sides; macOS `/var` → `/private/var`) |
| Output folder `/tmp/repo-other` next to `/tmp/repo` | Allowed — compare path segments, not string prefixes |
| Config invalid **and** git missing | Only `CONFIG_INVALID` is reported |

## Definition of Done

- [ ] `preflight.test.ts` proves the cli.md §7 order, first-failure-stops, AC-02c inside-repo (incl. git dir and prefix-sibling), AC-18 refusal before analysis and AC-19 write refusal naming the folder
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
