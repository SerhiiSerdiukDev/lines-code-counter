---
id: T4
title: "Parse the lcc command line into RunOptions, resolve the report path and read the configuration file bytes"
layer: "ports"
deps: ["T1"]
blocks: ["T13", "T19"]
acs: ["AC-01", "AC-06", "AC-22"]
files_hint: ["src/cli/args.ts", "src/cli/configBytes.ts", "src/cli/help.ts", "src/config/options.ts", "test/unit/cli/args.test.ts", "test/unit/config/options.test.ts"]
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

# T4 — Parse the lcc command line into RunOptions, resolve the report path and read the configuration file bytes

## Place in the sequence

- **Blocked by:** T1 — Register every CLI error code with its exit number, the shared valu… · **Blocks:** T13 — Declare the pipeline ports and run the fail-closed preflight in the…, T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Wave:** 2, after its deepest dependency (T1, wave 1).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** to run one command against a local clone and get one report file
> **So that** I can open it in a browser, offline, and see what the codebase is made of
>
> — `spec.md §4, US-01, verbatim` · full text: [spec.md](../spec.md)

Gives the run one validated `RunOptions` (repo, report path rule, config path, CLI patterns, jobs, verbose) and the help text, so the rest of the pipeline never touches `argv`.

## Inlined context

> ├── cli/        main.ts — composition root: parseArgs → RunOptions, reads the config file bytes, …
> ├── config/     options + defaults (output path, jobs), default noise patterns, JSON config parse + …
>
> — `sad.md §5, cli + config modules, abridged` · full text: [sad.md](../sad.md)

> Parsed by `node:util` `parseArgs` with `strict: true` and `allowPositionals: true`. An unknown option
> or a missing option value is a `USAGE` error. A single-value option given twice keeps the **last**
> value (`parseArgs` last-wins). Relative paths resolve against the current working directory.
>
> — `contracts/cli.md §3, parseArgs rules, verbatim` · full text: [cli.md](../contracts/cli.md)

> **Environment.** `lcc` reads no environment variables of its own. It finds `git` through `PATH`. It
> starts every `git` child with the team lead's global and system git configuration switched off,
> optional locks off and lazy fetching disabled (sad.md §8 Git process isolation). So a personal git
> setting never changes the figures. `lcc` does not read stdin.
>
> — `contracts/cli.md §3, Environment, verbatim` · full text: [cli.md](../contracts/cli.md)

`main.ts` itself is wired in T19 — this task adds parsing and pure helpers only and leaves the current `run()` untouched.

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
> | `--config <path>` | `-c` | path to a JSON file (§4) | none: no file is read | no | The file must exist, be readable and match §4 (`CONFIG_INVALID`). The tool never looks for a configuration file on its own. | US-03, US-06, AC-06, AC-14, AC-22; ADR-0007 |
> | `--ignore <pattern>` | `-i` | one pattern in ignore-file syntax | none | **yes**, one pattern per flag | Each pattern passes the §4.3 rules (`IGNORE_PATTERN_INVALID`). A pattern that starts with `-` must be given inline: `--ignore=-foo`. | US-03, AC-06, AC-07; ADR-0004 |
> | `--jobs <n>` | `-j` | whole number ≥ 1 | number of available CPUs (`os.availableParallelism()`) | no | Must match `^[1-9][0-9]*$` (`USAGE`). It caps the concurrent `git blame` processes. It never changes the figures. | sad.md §8 Concurrency |
> | `--verbose` | — | flag | off | no | — Prints per-phase timings at the end of the run, and the stack of an unexpected error. | sad.md §7, CLAUDE.md §Conventions |
> | `--help` | `-h` | flag | — | no | — Prints the help text (§10.4) to stdout and exits 0 without validating the other options. | existing `src/cli/main.ts` |
> | `--version` | `-v` | flag | — | no | — Prints the package version to stdout and exits 0. `--version` wins over `--help`. | existing `src/cli/main.ts` |
>
> — `contracts/cli.md §3, options table, abridged` · full text: [cli.md](../contracts/cli.md)

> **`<repo-name>`** is the name of the resolved repository root folder (for a linked working copy, the
> working copy's own top-level folder). Every character outside `[A-Za-z0-9._-]` is replaced by `-`,
> runs of `-` collapse to one, and leading or trailing `-` and `.` are removed. An empty result becomes
> `repository`. Example: `~/code/Web App/` → `Web-App-lcc.html`.
>
> — `contracts/cli.md §3, <repo-name>, verbatim` · full text: [cli.md](../contracts/cli.md)

> ```
> Usage: lcc [options] <repo>
>
> Writes one offline HTML report of how the surviving lines in <repo> divide by
> file type and by author, now and month by month along its history.
>
> Options:
>   -o, --output <path>     report file, or a folder to write <repo-name>-lcc.html into
>                           (default: ./<repo-name>-lcc.html; never inside <repo>)
>   -c, --config <path>     JSON configuration file with "ignore" and "aliases"
>   -i, --ignore <pattern>  extra ignore pattern (repeatable; "!" is not supported)
>   -j, --jobs <n>          concurrent git blame processes (default: CPU count)
>       --verbose           phase timings, and stacks for internal errors
>   -h, --help              show this help
>   -v, --version           show the version
>
> Per-author figures describe the codebase's composition, not anyone's productivity.
> ```
>
> — `contracts/cli.md §10.4, Help text, verbatim` · full text: [cli.md](../contracts/cli.md)

> `configuration file <path>: <problem>`. `<problem>` is one of `not found`, `cannot be read (<os reason>)`, …
>
> — `contracts/cli.md §6, CONFIG_INVALID (read part), abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-01 — happy path

> **Given** a team lead has a complete local clone of a repository with history
> **When** the team lead runs the tool against that clone
> **Then** the tool writes one report file (in the folder the tool was run from, unless the team lead chose another location), tells the team lead where it was written, and the report opens in a browser with no network connection and shows the composition tables and both over-time charts
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-06 — happy path

> **Given** a team lead who adds their own ignore pattern, for example for snapshot files, on the command line or in their configuration file
> **When** the tool runs
> **Then** files matching that pattern are excluded from every table and chart in addition to the default noise files, and the report lists the team lead's pattern among those in effect
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-22 — error

> **Given** a team lead who passes a configuration file that does not exist, cannot be read, or cannot be understood
> **When** the team lead runs the tool
> **Then** the tool stops before analysing anything, names the file and what is wrong with it, and writes no report
>
> — `spec.md §5, AC-22, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `parseCliArgs(argv)` with `parseArgs({ strict: true, allowPositionals: true })`; `--ignore` `multiple: true`; exactly one positional else `USAGE`; `--jobs` must match `^[1-9][0-9]*$` else `USAGE`; message ends with `. Usage: lcc [options] <repo>` — `src/cli/args.ts`
- [ ] `RunOptions` type + `defaultJobs()` = `os.availableParallelism()` — `src/config/options.ts`
- [ ] `repoName(rootPath)` sanitiser and `resolveReportPath({ output, cwd, repoRoot, outputIsDir })` (existing folder → `<repo-name>-lcc.html` inside; else the path itself; default `./<repo-name>-lcc.html`) — pure, in `src/config/options.ts`
- [ ] `readConfigBytes(path)` → text, or `CONFIG_INVALID` `not found` / `cannot be read (<os reason>)` — `src/cli/configBytes.ts`
- [ ] `HELP_TEXT` exactly as cli.md §10.4 — `src/cli/help.ts`
- [ ] Unit tests for every option row, last-wins, `--ignore=-foo`, `repoName` examples — `test/unit/cli/args.test.ts`, `test/unit/config/options.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| No positional / two positionals | `USAGE` (exit 2) |
| `-j 0`, `-j 1.5`, `-j abc` | `USAGE` |
| `-o a -o b` | Last wins: `b` |
| `--ignore -foo` | `USAGE` (missing value); `--ignore=-foo` is accepted |
| `~/code/Web App/` | `Web-App-lcc.html` |
| Root folder named `...` or `---` | `repository-lcc.html` |
| `--version --help` | Version wins |
| `--config` path is a folder | `CONFIG_INVALID` `cannot be read (EISDIR…)` |

## Definition of Done

- [ ] `test/unit/cli/args.test.ts` covers every cli.md §3 row incl. `USAGE` failures
- [ ] `test/unit/config/options.test.ts` pins `repoName` and `resolveReportPath` (AC-01 default location)
- [ ] `readConfigBytes` unit/integration test proves AC-22 `not found` and `cannot be read` messages
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
