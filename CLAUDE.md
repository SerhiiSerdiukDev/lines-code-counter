# lines-code-counter (`lcc`)

A local CLI that reads a git repository's history through the system `git` binary and writes **one
self-contained HTML report** showing which authors' lines are still alive, by month and year.
Intent: [`docs/idea-brief.md`](docs/idea-brief.md). Architecture map (source of truth for structure
and conventions): [`docs/architecture-map.md`](docs/architecture-map.md). Roadmap: [`docs/roadmap.md`](docs/roadmap.md).

## Commands

| Purpose | Command |
|---|---|
| Install | `npm ci` |
| Build (`tsc` → `dist/`) | `npm run build` |
| Test (vitest; builds the CLI first via globalSetup) | `npm test` |
| Browser test of the report (headless Chromium via `playwright-core`; once: `npx playwright-core install --only-shell chromium`) | `npm run test:browser` |
| Progress-cadence test (opt-in, ~40 s; weekly + on demand in `.github/workflows/cadence.yml`) | `LCC_CADENCE=1 npx vitest run --project default test/integration/progress` |
| Lint (eslint + typescript-eslint, typed) | `npm run lint` |
| Typecheck / vet (`tsc --noEmit`) | `npm run typecheck` |
| Run the CLI | `node dist/cli/main.js --version` (bin: `lcc`) |

CI (`.github/workflows/ci.yml`) runs exactly: `npm ci` → lint → typecheck → test → browser install → test:browser → build on Node 24.

## Stack

TypeScript (`strict`, ESM, `nodenext`) on Node.js 24 LTS, npm. CLI args via built-in
`node:util` `parseArgs` — no CLI framework. See [ADR-0001](docs/adr/0001-use-typescript-on-node-24.md).

## Module layout and dependency direction

Pipeline with light ports/adapters ([ADR-0002](docs/adr/0002-structure-as-pipeline-with-ports-and-adapters.md)),
plus an application layer `src/pipeline/` ([feature ADR-0005](docs/features/lines-code-counter/adr/0005-orchestrate-the-run-in-an-application-layer-pipeline-module.md)):
`cli → pipeline → (git via GitPort, analysis) → report`, dependencies point **inward to `analysis`**.
`analysis` and `config` import only `shared`; `pipeline` imports `analysis`, `config`, `shared` and
declares the ports `git` and `report` satisfy structurally; only `cli` imports adapters.

| Module | Role |
|---|---|
| `src/cli/` | Driving port. `main.ts` is the bin entry and the **only composition root** |
| `src/config/` | Run options, default noise ignore list, user ignore patterns, JSON config file, alias list |
| `src/pipeline/` | App layer: ports, fail-closed preflight, sample-point walk with incremental re-blame, progress |
| `src/git/` | Adapter over the system `git` CLI — returns typed data |
| `src/analysis/` | **Pure** domain: classify, attribute, aggregate. No I/O, plain data in/out |
| `src/report/` | Adapter: renders aggregates to one escaped HTML string and writes it |
| `src/shared/` | `AppError` + error codes, small shared types |

- Modules export plain functions and types. No DI container, no global singletons; adapters are
  passed as arguments from `src/cli/main.ts`.
- Only `git/`, `report/` (file write) and `cli/` touch the outside world.
- Where new things go: a metric → `src/analysis/` + unit test; a git query → `src/git/` +
  integration test on a temp repo; a report section → `src/report/` via the shared table/chart
  helpers; a CLI flag → `src/cli/` (`parseArgs`) + `src/config/` (default + validation).

## Conventions

- **Errors:** throw `new AppError(code, message)` from `src/shared/errors.ts`; add new codes to
  `ErrorCode` and the `EXIT_CODES` map. `run()` in `src/cli/main.ts` catches it, prints **one**
  stderr line (`lcc: …`) and returns the mapped exit code. Anything else is an internal error
  (exit 1); its stack is printed only with `--verbose`. `run()` never calls `process.exit`.
- **Tests:** vitest, `*.test.ts` under `test/`, mirroring `src/` (`test/unit/…`, `test/integration/…`).
  Unit tests cover `analysis/` with plain data. Integration tests build a real temp repo with
  `test/helpers/tempRepo.ts` (fixed `GIT_AUTHOR_*` / `GIT_COMMITTER_*`, isolated from global git
  config) and run `git/` or the built CLI (`cliEntry` from `test/helpers/buildCli.ts`) against it.
  Precedents: `test/unit/smoke.test.ts`, `test/integration/cli.smoke.test.ts`. The report's browser
  behaviour is tested in `test/browser/` (vitest project `browser`), asserting on Chart.js data, not pixels.
- **Child processes:** spawn `git` with `execFile` / `spawn` and an **argument array — never a
  shell string**. Stream `blame` output; run it with bounded concurrency.
- **IDs:** none generated. Identity = commit SHA, blob SHA, file path; authors keyed by normalized email.
- **No datastore, no migrations.** Reads go through `src/git/` only; the one write is the report
  file. See [ADR-0003](docs/adr/0003-read-git-via-system-cli-no-datastore.md).

## Hard rules

- **Read-only to the analysed repo.** No checkout, no worktree changes, no writes into it. Use
  `git ls-tree <rev>` and `git blame <rev> -- <path>` instead of checking revisions out.
- **Requires `git` on PATH**; never bundle or re-implement git. Missing git → `AppError`.
- **One chart library: Chart.js**, inlined as UMD. The report is one offline `.html` file — no
  CDN, no second chart library, no CSS framework, no report build step; vanilla CSS in one
  inlined `<style>` block, data as embedded `<script type="application/json">`. See
  [ADR-0004](docs/adr/0004-emit-one-self-contained-html-with-inlined-chartjs.md).
- **No network at runtime** beyond what `git` itself does.
- **Not a productivity tool:** report wording frames per-author numbers as codebase composition.
