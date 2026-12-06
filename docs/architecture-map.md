---
status: current
mode: greenfield-bootstrap   # current (brownfield scan) | greenfield-bootstrap (target foundation)
updated_at: "2026-12-04"
reflects_commit: "58d6c77"
# machine-readable keys — the DECIDED toolchain (greenfield); "" = not decided / not applicable.
# implement's command-detection cascade reads test_cmd/lint_cmd right after the settings override.
language: "typescript (node 24 LTS, ESM)"
build_cmd: "npm run build"
test_cmd: "npm test"
lint_cmd: "npm run lint"
migration_tool: ""           # no datastore → no migrations (ADR-0003)
frontend: "generated static html report + chart.js (inlined umd, vanilla js)"
---

# Architecture map — lines-code-counter

> **Greenfield foundation.** This is the **target baseline**: what `/sdd:scaffold` builds and what
> every feature builds into. It was produced by `survey` in a foundation session and is read by
> specify / design / data-model / implement. Once code exists, refresh it with `survey`
> (brownfield mode). Intent comes from [`docs/idea-brief.md`](./idea-brief.md). The foundational
> decisions are in [`docs/adr/`](./adr/).

## Stack

- **Language / runtime:** TypeScript (`strict`, ES modules) on Node.js 24 LTS, with npm as the package manager. See [ADR-0001](./adr/0001-use-typescript-on-node-24.md).
- **CLI:** argument parsing uses `node:util` `parseArgs` (built-in, so no CLI framework dependency). The binary is exposed through `package.json` `bin` (`lcc`).
- **Git access:** the tool runs the system `git` binary as a child process: `rev-list --first-parent`, `ls-tree -r`, `blame --line-porcelain`, `show`. Private repos use the operator's own local git credentials. See [ADR-0003](./adr/0003-read-git-via-system-cli-no-datastore.md).
- **Report:** one self-contained `.html` file. Chart.js UMD is inlined in a `<script>` tag, and tables and data are embedded as JSON. It works offline and loads nothing from a CDN. See [ADR-0004](./adr/0004-emit-one-self-contained-html-with-inlined-chartjs.md).
- **Build / test / lint:** `npm run build` (`tsc` → `dist/`), `npm test` (vitest), `npm run lint` (eslint + typescript-eslint), `npm run typecheck` (`tsc --noEmit`, which is the vet step).

## C4 — system as it is

Target baseline (to be scaffolded): one CLI process, the git CLI as its only data source, and one HTML file as its output.

```mermaid
C4Container
    title Target containers — lines-code-counter
    Person(lead, "Team lead", "Runs the tool locally and opens the report")
    System_Ext(gitcli, "git CLI", "System git binary with the operator's credentials")
    ContainerDb(repo, "Local git clone", "git object store", "The analysed GitHub repository")
    Container(cli, "lcc CLI", "TypeScript / Node 24", "Parses args, samples history, blames files, aggregates")
    Container(report, "Report file", "Static HTML + inlined Chart.js", "Tables plus line and stacked-column charts")
    Rel(lead, cli, "Runs", "terminal")
    Rel(cli, gitcli, "Spawns rev-list, ls-tree, blame", "child_process")
    Rel(gitcli, repo, "Reads objects and history")
    Rel(cli, report, "Writes", "fs")
    Rel(lead, report, "Opens", "browser, offline")
```

## Module inventory

Pipeline + light ports/adapters ([ADR-0002](./adr/0002-structure-as-pipeline-with-ports-and-adapters.md)), extended by the application-layer `src/pipeline/` module ([feature ADR-0005](./features/lines-code-counter/adr/0005-orchestrate-the-run-in-an-application-layer-pipeline-module.md)). Dependencies point inward: `analysis` and `config` import only `shared`; `pipeline` imports `analysis`, `config` and `shared` and declares the ports (`GitPort`, `OutputPort`) that `git` and `report` satisfy structurally; only `cli` imports adapters. Only `git/`, `report/` (file write) and `cli/` touch the outside world.

| Module | Path | Layers | Wired at | Responsibility |
|---|---|---|---|---|
| cli | `src/cli/` | ports (driving) | `src/cli/main.ts` (bin entry) | Parses args, reads the config file bytes, binds the git and output adapters to the pipeline ports, prints progress and the result path, maps errors to exit codes |
| config | `src/config/` | app | `src/cli/main.ts` | Run options, default noise ignore list, user ignore patterns |
| git | `src/git/` | infra (adapter) | `src/cli/main.ts` | Typed wrapper over the `git` child process: sample commits, list files, blame |
| pipeline | `src/pipeline/` | app | called by `src/cli/main.ts` | Ports, the fail-closed preflight (contracts/cli.md §7) and the sample-point walk with incremental re-blame; emits progress events |
| analysis | `src/analysis/` | domain (pure) | called by `src/pipeline/` | Classifies file types, attributes lines to authors, aggregates by month and year. No I/O |
| report | `src/report/` | infra (adapter) | `src/cli/main.ts` | Renders the aggregates into one HTML string (escaped) and writes it |
| shared | `src/shared/` | domain | imported everywhere | `AppError` + error codes, small shared types |

## Conventions (cited — the rules a new feature must match)

Foundation rules. The scaffold materializes each one, and from then on the cited file is the precedent.

- **Module wiring / registration:** composition happens in one place, `src/cli/main.ts`. Modules export plain functions and types. There is no DI container and there are no global singletons. Adapters are passed as arguments, which makes the `analysis` input pure data. Precedent: `src/cli/main.ts` (after scaffold).
- **Error handling:** throw `AppError(code, message)` from `src/shared/errors.ts`. `main.ts` catches it, prints one line to stderr and exits with the code mapped to it. Unexpected errors print a stack only with `--verbose`. Precedent: `src/shared/errors.ts` (after scaffold).
- **IDs:** no generated IDs. Identity is the commit SHA, the blob SHA and the file path. Authors are keyed by normalized email (alias merging is decided in specify).
- **Persistence / DB access:** none. Reads go through `src/git/` only, and the one write is the report file. Any blame cache is a design-time choice made per feature ([ADR-0003](./adr/0003-read-git-via-system-cli-no-datastore.md)).
- **Migrations:** N/A (no datastore).
- **Tests:** vitest. Test files are `*.test.ts` under `test/`, mirroring the `src/` layout (`test/unit/…`, `test/integration/…`). Unit tests cover `analysis/` with plain data. Integration tests create a real temp git repo with scripted commits (fixed author and date env vars) and run `git/` or the whole CLI against it. Precedent: `test/smoke.test.ts` (after scaffold).
- **Inter-module communication:** direct function calls: `cli` → `pipeline` (preflight, walk) → `git` (through `GitPort`) and `analysis` → `report`. No events.
- **Child processes:** `git` is spawned with `execFile`/`spawn`, always with an argument array and never a shell string. Output is streamed for `blame` and run with bounded concurrency.
- **UI / styling (generated report):** semantic HTML tables plus one inlined `<style>` block. Chart.js is the only JS library. See §Frontend.

## Datastores

| Store | Engine | Accessed via | Notes |
|---|---|---|---|
| Local git clone | git object store | `src/git/` → system `git` CLI | Read-only input, never written to |
| Report file | filesystem | `src/report/` | Single output `.html`, overwritten each run |

## Frontend / UI foundation

The only UI is the **generated report**: a static HTML file, not an app. Reuse means: every new table or chart goes through the same `src/report/` renderer and helpers. Don't add a second chart library or a CSS framework.

- **Component library / design system:** none. Small render helpers in `src/report/` (`table()`, `chart()` sections), to be scaffolded.
- **Design tokens:** CSS custom properties in the single inlined `<style>` block in `src/report/` (to be scaffolded).
- **Styling approach:** vanilla CSS, inlined. No Tailwind and no build step for the report.
- **Shared primitives:** HTML-escape helper, the table renderer, and a Chart.js config builder for `line` and stacked `bar` (`scales.x.stacked` / `scales.y.stacked`).
- **State / data-fetching:** none. Data is embedded as a JSON `<script type="application/json">` block that the chart init script reads.
- **Closest UI precedent:** none yet. The first report feature sets it.

## Where things live / closest precedents

- A new **metric or aggregation** → a pure function in `src/analysis/`, with a unit test on plain data.
- A new **git query** → a function in `src/git/` that returns typed data, with an integration test on a temp repo.
- A new **report section** (table or chart) → `src/report/`, composed from the shared table and chart helpers.
- A new **CLI flag** → `src/cli/` (`parseArgs` options) + `src/config/` (default + validation).

## Constraints & known tech-debt

- **Requires `git` on PATH** (≥ 2.x). The tool never bundles or re-implements git. Missing git is an `AppError` with a clear message.
- **Blame cost on large, long-lived repos** (about 60–72 monthly sample points) is the main performance risk (idea brief §6.1). The sampling interval, concurrency and caching are decided in specify/design, not here.
- **Read-only to the analysed repo.** No checkout, no worktree changes, no writes into it. Use `git blame <rev> -- <path>` and `ls-tree <rev>` instead of checking revisions out.
- **No network access** at runtime beyond what `git` itself does. The report must open offline.
- **Not a productivity tool.** Wording in the report frames per-author numbers as codebase composition (idea brief §5).

## Reconciliation with the authored architecture doc

There is no authored architecture doc, so this map is the reference. The intent comes from `docs/idea-brief.md` (status Draft, outcome ready-for-specify).
