---
status: Draft
owner: "Serhii Serdiuk"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-05"
feature_size: "L"
target_surfaces: [cli, web-frontend]
---

# Software Architecture Document — lines-code-counter

## 1. Introduction and goals

**Intent.** `lcc` is a locally run command-line tool. It reads a local clone of a long-lived repository through the system `git` binary and writes one self-contained, offline HTML report about the codebase's composition. The report shows how the surviving lines at the checked-out commit divide by file type and by author, and how that composition changed month by month and year by year along the first-parent history. It holds tables and two over-time charts (line and stacked column), and each chart can be switched between monthly and yearly and between file type and author. The tool is built for one team lead who wants to understand what a 5–6-year-old SaaS UI codebase is made of. The report describes the codebase, not people's performance (spec §2, §3).

**Top-3 quality goals (1-liners; full scenarios in §10):**

1. **Trustworthy figures.** Every surviving line is attributed exactly as plain `git blame` attributes it, using only the analysed repository's own settings. The file-type, author and overall totals are equal at every sample point.
2. **Safe to run and to open.** The analysed repository is never changed. The report loads nothing from outside itself, and nothing taken from the repository runs in the browser.
3. **Feasible on a large, long-lived history.** A full-history run on a 5–6-year repository completes with visible progress and produces a report of bounded size. The runtime target stays open until the recon pass (§11).

**Stakeholders.**

| Role | Interest | Sign-off owner? |
|---|---|---|
| Team lead | Runs the tool on their own machine against an analysed repository and reads the report (US-01…US-08) | No |
| Developers named in the report | Affected by the report but not its users: their names and email addresses appear in it, framed as composition and not productivity (spec §1, §6.1) | No |
| Security Lead | Light review of output escaping and of the personal-data notice during `review` (spec §6.1) | No |
| Tech Lead (Serhii Serdiuk, owner) | SAD approval | Yes |

**Decision overrides.**

- Decision override: scope of the «never re-implement git» rule — rationale: the CLAUDE.md hard rule covers reading and interpreting the analysed repository's data (history, trees, blame, mailmap, binary detection), which always goes through the `git` binary (ADR-0003, §8). The tool's own path filter is not git data: it borrows only the ignore-file syntax (spec §1), so matching it in-process with the `ignore` library (ADR-0004) is within the rule. Owner decision 2026-12-05, critic review.

## 2. Constraints

**Technical.**
- TypeScript (`strict`, ESM, `nodenext`) on Node.js 24 LTS, npm ([repo ADR-0001](../../adr/0001-use-typescript-on-node-24.md)). CLI arguments are parsed with the built-in `node:util` `parseArgs`, with no CLI framework.
- The system `git` binary must be on PATH. The tool never bundles or re-implements git. The minimum git version is **2.45.0**, set by the newest flag the git adapter relies on: `--no-lazy-fetch` (2.45.0), which keeps a run from fetching anything (also `--attr-source`, 2.41.0, and `--diff-merges`, 2.31.0). The preflight checks it (`GIT_TOO_OLD`). Development currently runs on git 2.54.
- There is no datastore and no migrations. History is read only through the `git` CLI, and the only write is the report file ([repo ADR-0003](../../adr/0003-read-git-via-system-cli-no-datastore.md)).
- The report is one offline `.html` file with Chart.js (the only chart library) inlined as UMD from `node_modules` at render time. It uses vanilla CSS in one `<style>` block, embeds its data as `<script type="application/json">`, and has no report build step ([repo ADR-0004](../../adr/0004-emit-one-self-contained-html-with-inlined-chartjs.md)).
- The code is a pipeline `cli → git → analysis → report` with a pure `analysis` core and a single composition root, `src/cli/main.ts` ([repo ADR-0002](../../adr/0002-structure-as-pipeline-with-ports-and-adapters.md)).
- At runtime the tool uses no network beyond what local `git` does. A clone that would need the network (shallow or partial) is refused (AC-18).

**Organisational.**
- One owner-developer (Serhii Serdiuk). There is no external deadline and no effort budget; the motivation is a tool of the owner's own (spec §1).
- Delivery follows roadmap steps 2–5 in waves (snapshot → history ∥ aliases → stacked columns). Step 6, scaling to the target repository, is fog and is tracked in §11.

**Conventions.**
- [`CLAUDE.md`](../../../CLAUDE.md) and [`docs/architecture-map.md`](../../architecture-map.md) §Conventions are authoritative.
- Errors are thrown as `new AppError(code, message)` from `src/shared/errors.ts`, with each code added to `ErrorCode` and `EXIT_CODES`. `run()` prints one `lcc: …` stderr line and never calls `process.exit`.
- Child processes are spawned with `execFile`/`spawn` and an argument array, never a shell string. `blame` output is streamed and blame runs with bounded concurrency.
- No IDs are generated. Identity is the commit SHA, blob SHA and path; authors are keyed by lower-cased email after alias merging (spec §1).
- Tests use vitest under `test/unit` and `test/integration`, mirroring `src/`. Integration tests use temporary repositories built with `test/helpers/tempRepo.ts`.

**Regulatory / external.**
- Data classification is internal (spec §6.1). The report contains contributors' display names and email addresses. No data leaves the machine and no new personal data is collected.
- The report's first screen carries a personal-data notice, and every per-author table and chart carries the composition framing (AC-16).
- A light security review of output escaping and the personal-data notice is required during `review` (spec §6.1).

## 3. Context and scope

A team lead runs `lcc` on their own machine against a local clone they already have. The tool reads that clone's committed history through the system `git` binary, using only the team lead's own file permissions. It writes one HTML file outside the clone, and the team lead opens that file offline in a browser and may share it inside the team. The only external dependencies are the `git` binary, the clone it reads, and the browser that renders the report. There is no network service, identity provider or hosting (spec §3 non-goals).

<!-- brownfield: skeleton scaffolded at 9d9c5ad per docs/architecture-map.md (greenfield-bootstrap): empty module stubs in src/{cli,config,git,analysis,report}, AppError with the USAGE code only, the run()/Io composition root, and the temp-repo + built-CLI test helpers; no feature code yet -->

**External systems (in / out):**

| Actor or system | Type | Interaction |
|---|---|---|
| Team lead | Person | Runs `lcc` with a clone path and optional output path, configuration file and ignore patterns. Reads progress and errors in the terminal and opens the report |
| Developers named in the report | Person (external, affected) | Authored the analysed history. Their names and emails appear in the report; they never interact with the tool |
| `git` CLI | System (external, system binary) | Spawned by `lcc` as a read-only child process to locate the repository, list history and trees, blame files and resolve author identities |
| Analysed repository | System (external, local clone) | Read through `git` only and never written to. Its `.mailmap` and blame settings apply; the team lead's personal and system git settings do not |
| Web browser | System (external) | Opens the report file offline. Runs only the report's own inlined script (Chart.js plus the view switcher) |

**Trust boundary.** Everything read from the analysed repository is untrusted data: paths, names, emails and file contents. The same applies to anything the repository's configuration could make `git` execute. Repository content crosses into the report only as escaped text, and the tool never runs hooks or other repository content (spec §6.1 abuse cases).

**C4 Context (L1):**

```mermaid
C4Context
    title lines-code-counter — System Context

    Person(lead, "Team lead", "Runs lcc on their own machine and reads the report")
    Person_Ext(devs, "Developers named in the report", "Affected by the report, not its users")

    System(lcc, "lines-code-counter (lcc)", "Local CLI that writes one offline HTML report of codebase composition")
    System_Ext(git, "git CLI", "System git binary, spawned read-only")
    SystemDb_Ext(repo, "Analysed repository", "Local clone with full history, never written to")
    System_Ext(browser, "Web browser", "Opens the report file offline")

    Rel(lead, lcc, "Runs with clone path, options, config file", "terminal")
    Rel(lcc, git, "Spawns read-only history, tree, blame and identity queries", "child process")
    Rel(git, repo, "Reads commits, trees, blobs, .mailmap", "local filesystem")
    Rel(devs, repo, "Authored the history in")
    Rel(lead, browser, "Opens the written report")
    Rel(browser, lcc, "Renders the report file lcc wrote, no network", "file")
```

## 4. Solution strategy

Repo-level foundation decisions live in [`docs/adr/`](../../adr/) and are cited here as **repo ADR-NNNN**. This feature's own decisions live in [`adr/`](./adr/) and are cited as **ADR-NNNN** (§9).

**Top strategic choices (the seeds for ADRs):**

1. **Two surfaces: the `lcc` CLI and the generated report** (`target_surfaces: [cli, web-frontend]`, [ADR-0001](./adr/0001-build-the-cli-and-the-report-as-two-surfaces.md)). The CLI does all the reading, counting and aggregating. The report is a separate C4 container: a static, interactive browser document whose views (monthly/yearly × file type/author, on two charts) switch without regenerating it (AC-08, AC-12). This serves quality goals 1 and 2, because the report is where the figures and the untrusted content are shown.
   - **Report UI architecture.** This is inline and not an ADR, because repo ADR-0004 already excludes the alternatives (server-rendered pages, or an SPA framework with a build step). The report is one static HTML document. Tables are rendered to escaped HTML by `src/report` at generation time. Charts are drawn in the browser by the inlined Chart.js from one embedded JSON data block. View state is two in-memory toggles per chart (granularity and dimension). There is no routing, no state library and no persistence between page loads.
2. **Incremental, exact history computation** ([ADR-0002](./adr/0002-re-blame-only-paths-touched-since-the-previous-sample-point.md)). Sample points are walked oldest to newest. Only paths that are new, that a first-parent commit (merges diffed against their first parent) touched since the previous sample point, or whose blob differs from the previous point's (a safety net for a name the touched list could miss, review G-01), are blamed again. Every other counted path carries its per-commit line counts over in memory. The figures stay identical to blaming every file at every point, which serves quality goal 1, and the blame work shrinks to roughly "files at the first point + files changed per month", which serves quality goal 3. Nothing is kept between runs; reuse across runs is a lever reserved for roadmap step 6 (spec §1, §11).
3. **Lines are attributed through their commit, and identity is resolved once per commit** ([ADR-0003](./adr/0003-resolve-authors-per-commit-from-one-mailmap-pinned-log-pass.md)). Blame contributes only "commit SHA → line count" per file. One streamed `git log` over every commit reachable from the checked-out commit gives each commit's raw author address and its mailmap-applied identity, with the mailmap pinned to the checked-out commit's `.mailmap`. The pure analysis core then applies the alias list on top; the alias list wins and its overrides are recorded (AC-13–AC-15b). This serves quality goal 1. It also keeps uncommitted `.mailmap` edits out of the figures (AC-21), because `git blame` itself applies the working-folder `.mailmap` (verified on git 2.54).
4. **Ignore patterns are matched in-process, case-sensitively, by the `ignore` library** ([ADR-0004](./adr/0004-match-ignore-patterns-in-process-with-the-ignore-library.md)). Default noise patterns, configuration-file patterns and command-line patterns become one matcher, a pure function of the relative path. Neither the analysed repository's own `.gitignore` nor its `core.ignoreCase` takes part. Validity (AC-07) follows a small, explicit rule set in `src/config`. Files `git` treats as binary are excluded separately, using git's own judgement (§8).
5. **Fail closed before analysing, write atomically after.** All input checks run in a preflight before any history is read. They cover: `git` reachable; folder inside a non-bare clone with commits; clone neither shallow nor partial; configuration file and patterns valid; alias list conflict-free; output location outside the repository and writable. Any failure stops with one message and writes nothing (AC-02c, AC-07, AC-15, AC-17–AC-20, AC-22). The report is rendered completely in memory, written to a temporary file next to the target, and renamed over it, so a failed run never touches an existing report (AC-02b).
6. **Same clone, same report.** `git` is spawned with the team lead's global and system configuration switched off, the mailmap pinned to the checked-out commit, optional locks off and lazy fetching disabled. The analysis is pure and has no clock or locale input; months are computed in UTC. This serves quality goals 1 and 2 (attribution-accuracy NFR with a hostile personal configuration, read-only NFR).

Each tactical decision in later sections should trace to one of these seeds. Tactical decisions that *contradict* a strategic choice are red flags — surface them in §11.

## 5. Building block view

The style is the repo's pipeline with light ports and adapters (repo ADR-0002), extended by one application-layer module, `src/pipeline/` ([ADR-0005](./adr/0005-orchestrate-the-run-in-an-application-layer-pipeline-module.md)). `src/cli/main.ts` stays the only composition root. It parses arguments, reads the configuration file's bytes, creates the git adapter and the output adapter, and passes them to the pipeline as arguments. The pipeline runs the preflight and then the sample-point walk with incremental re-blame (ADR-0002). It drives `git` only through the port interfaces it declares, and turns adapter results into calls to the pure `analysis` core. `analysis` builds the composition at every sample point and the finished chart views ([ADR-0006](./adr/0006-precompute-every-chart-view-in-the-analysis-core.md)). `report` turns that model into one escaped HTML document and writes it atomically. Dependencies point inward. `analysis` and `config` import only `shared`. `pipeline` imports `analysis`, `config` and `shared`, and declares the ports that `git` and `report` satisfy structurally. Only `cli` imports adapters.

**Internal decomposition** (indicative file layout; `tasks` may adjust names inside a module):

```
src/
├── cli/        main.ts — composition root: parseArgs → RunOptions, reads the config file bytes,
│               wires adapters, prints the progress line + result path, maps AppError → exit code
├── config/     options + defaults (output path, jobs), default noise patterns, JSON config parse +
│               validation (ADR-0007), ignore-pattern validity rules (ADR-0004), alias-list conflict check
├── pipeline/   ports (GitPort, OutputPort, ProgressSink), preflight (fail-closed checks in order),
│               run (sample-point walk, touched-path re-blame, bounded blame concurrency, progress events)
├── git/        process runner (argument arrays, isolated env, bounded pool, streamed stdout),
│               repository checks (root, bare, empty, shallow, partial), first-parent timeline,
│               touched paths per interval, tree listing + binary set + LFS-pointer probe,
│               blame → commit→line-count, identity pass (mailmap pinned, ADR-0003)
├── analysis/   file type, counted-entry filter (ignore matcher, binary, LFS, submodule, symlink),
│               sample-point selection, identity + alias resolution + overrides, composition +
│               totals invariant, chart views (monthly/yearly × file type/author, top-10 + others)
├── report/     HTML escaping, tables, Chart.js config + embedded JSON data, view-switcher script,
│               notices, CSP, output-location probe, atomic write (temp file + rename)
└── shared/     AppError + ErrorCode/EXIT_CODES, shared value types (CommitSha, RelPath, AuthorKey)
```

**The report model (the `analysis` → `report` contract, ADR-0006).** The model is a plain, serialisable object holding:
- the analysed repository root, and the checked-out commit and its date;
- the current-composition tables by file type and by author, with every row, its count and its share, and each author's name and email;
- four chart views (monthly and yearly × file type and author). Each view carries ordered period labels, at most eleven series (ten named by contracts/cli.md D5 — current first by latest value, then departed by peak — plus «others»), the total per period and an incomplete-last-year flag;
- the ignore patterns in effect, the number of files excluded as binary, the number of distinct files skipped at any sample point because their names are not valid UTF-8 (`invalidNamesSkipped`, AC-05, review H-05), and the alias-list overrides of the repository's mailmap.

The browser script only selects among the precomputed views. It computes nothing that an acceptance criterion depends on.

**C4 Container (L2):** one container per declared surface (`cli`, `web-frontend`).

```mermaid
C4Container
    title lines-code-counter — Containers

    Person(lead, "Team lead", "Runs lcc and reads the report")

    Container_Boundary(sys, "lines-code-counter") {
        Container(cli, "lcc CLI", "TypeScript, Node 24", "Modules cli, config, pipeline, git, analysis, report: preflight, sample-point walk, incremental blame, aggregation, rendering")
        Container(report, "Report", "Static HTML, inlined Chart.js, view switcher", "Composition tables, line and stacked-column charts, notices, opens offline")
    }

    ContainerDb_Ext(config, "Configuration file", "JSON", "Team lead's ignore patterns and alias list, read only when passed")
    System_Ext(git, "git CLI", "System git binary, spawned read-only in an isolated environment")
    SystemDb_Ext(repo, "Analysed repository", "Local clone with full history, never written to")
    System_Ext(browser, "Web browser", "Opens the report file with no network")

    Rel(lead, cli, "Runs with clone path, output path, config path, ignore patterns", "terminal")
    Rel(cli, config, "Reads when its path is passed", "filesystem")
    Rel(cli, git, "Spawns timeline, tree, touched-path, blame and identity queries", "child process")
    Rel(git, repo, "Reads commits, trees, blobs, .mailmap", "local filesystem")
    Rel(cli, report, "Renders and writes atomically outside the repository", "filesystem")
    Rel(lead, browser, "Opens the report")
    Rel(browser, report, "Loads and runs only its inlined scripts", "file")
```

## 6. Runtime view

Participants are the §5 containers. Messages are semantic; the command, flag and exit-code contract arrives at the `api` stage (`contracts/cli.md`). The `sequences` stage completes AC coverage from these seeds.

**Critical flow 1: full run, happy path** (US-01–US-06; AC-01, AC-02, AC-03, AC-04, AC-08, AC-10, AC-13, AC-14, AC-15b, AC-21)

```mermaid
sequenceDiagram
    actor Lead as Team lead
    participant CLI as lcc CLI
    participant Cfg as Configuration file
    participant Git as git CLI
    participant Rep as Report
    Lead->>CLI: runs with clone path, output path, optional config path and ignore patterns
    opt configuration file path given
        CLI->>Cfg: read
        Cfg-->>CLI: JSON text
    end
    CLI->>CLI: preflight validates options, patterns and alias list
    CLI->>Git: locate repository root and check bare, empty, shallow, partial
    Git-->>CLI: repository root and checked-out commit
    CLI->>CLI: preflight checks output location is outside the repository and writable
    CLI->>Git: list first-parent commits with commit dates
    Git-->>CLI: timeline
    CLI->>CLI: select one sample point per UTC month
    CLI->>Git: identity pass over all reachable commits with mailmap pinned
    Git-->>CLI: commit to raw and mailmap-applied author
    loop each sample point, oldest to newest
        CLI->>Git: list tree, binary files and paths touched since previous point
        Git-->>CLI: entries and touched set
        CLI->>Git: blame new, touched or blob-changed counted paths with bounded concurrency
        Git-->>CLI: commit to line count per path
        CLI->>CLI: carry over the other paths, resolve authors, aggregate, check totals
        CLI-->>Lead: progress line at least every 10 s
    end
    CLI->>CLI: build tables and chart views, check totals at every sample point
    CLI->>Rep: write a temporary file next to the target, then rename over it
    CLI-->>Lead: report path, and whether an existing file was replaced
```

**Critical flow 2: fail closed** (US-08; AC-02b, AC-02c, AC-07, AC-15, AC-17, AC-18, AC-19, AC-20, AC-22)

```mermaid
sequenceDiagram
    actor Lead as Team lead
    participant CLI as lcc CLI
    participant Git as git CLI
    participant Rep as Report
    Lead->>CLI: runs
    alt invalid option, configuration file, ignore pattern or alias conflict
        CLI-->>Lead: one error line naming the file, pattern or address and why
    else git missing, or folder is not an analysable clone, or clone is shallow or partial
        CLI->>Git: probe version and repository state
        Git-->>CLI: missing, not a clone, bare, empty, shallow or partial
        CLI-->>Lead: one error line with the reason and how to fix it
    else output location inside the repository, or clone or output not permitted
        CLI-->>Lead: one error line naming the location
    else failure during analysis, such as a git error or a totals mismatch
        CLI->>CLI: discard the in-memory model and remove any temporary file
        CLI-->>Lead: one error line and a non-zero exit code
    end
    Note over CLI,Rep: no branch writes a report or touches an existing one
```

**Critical flow 3: reading the report** (US-02, US-04, US-05, US-07; AC-01, AC-08, AC-11, AC-12, AC-16, AC-16b)

```mermaid
sequenceDiagram
    actor Lead as Team lead
    participant Browser as Web browser
    participant Rep as Report
    Lead->>Browser: opens the report file with no network
    Browser->>Rep: loads the document under its content security policy
    Rep-->>Browser: escaped tables, notices and the embedded view data
    Browser->>Browser: inlined Chart.js draws both charts in the default view
    Lead->>Browser: switches a chart to yearly or to authors
    Browser->>Browser: view switcher selects the precomputed view and redraws
```

**Per-story flows (sequences stage).** One flow per spec §4 user story, in §4 order, so every §5 AC is covered (coverage table below). Participants use the generic runtime vocabulary. In the CLI flows, `<client>` is the team lead at the terminal, `<service>` is the `lcc` CLI container, `<external-system>` is the `git` CLI reading the analysed repository, and `<data-store>` is the local filesystem (the configuration file and the output folder). In the report flows, `<user>` is the team lead and `<ui>` is the report open in the browser. All flows are synchronous, in-process calls, so none of them needs an idempotency key, retries or a dead-letter path.

### US-01 — Generate the composition report

```mermaid
sequenceDiagram
    autonumber
    actor C as #lt;client#gt;
    participant S as #lt;service#gt;
    participant G as #lt;external-system#gt;
    participant D as #lt;data-store#gt;

    Note over C,D: Precondition: a complete local clone, every preflight check passed (US-08 flow)
    C->>S: run against a clone folder, a subfolder of it or a linked working copy
    S->>G: resolve the repository root and the checked-out commit
    G-->>S: repository root and commit
    S->>G: read committed history, trees and blame, read-only with isolated settings
    G-->>S: line counts per sample point and author identities
    S->>S: build tables and chart views, assert equal totals at every point
    alt analysis and rendering succeed
        S->>D: check whether a report already exists at the target
        D-->>S: exists or not
        S->>D: write the complete report to a temporary file beside the target
        S->>D: rename the temporary file over the target
        Note over S,D: persists report file, the only write, outside the analysed repository
        D-->>S: written
        S-->>C: report path, and that an existing file was replaced when one was there
    else a git command fails or the totals do not match
        S->>D: remove the temporary file if one was created
        S-->>C: one error line, any existing report left exactly as it was
    end
    Note over C,D: Postcondition: the report names the analysed root and commit, and the repository's branches, files, uncommitted changes and configuration are unchanged
```

### US-02 — Build the current composition tables

```mermaid
sequenceDiagram
    autonumber
    actor C as #lt;client#gt;
    participant S as #lt;service#gt;
    participant G as #lt;external-system#gt;

    Note over S,G: Precondition: root and checked-out commit resolved, counted-entry filter built (US-03 flow)
    S->>G: list the tree at the checked-out commit
    G-->>S: entries with paths and modes
    S->>S: keep counted regular files only
    S->>G: blame each counted file at that commit with bounded concurrency
    G-->>S: commit to line count per file
    S->>S: classify file type by the last dot, lower-cased, else no extension
    S->>S: resolve each commit to its author (US-06 flow)
    S->>S: sum lines per file type and per author, compute shares, order largest first
    alt file-type, author and overall totals differ
        S-->>C: internal error, no report written
    else totals equal
        S->>S: render both tables with name and email per author, plus the commit and its date
    end
    Note over C,S: Postcondition: the tables live in the report model until the atomic write of the US-01 flow
```

### US-03 — Keep noise out of the numbers

```mermaid
sequenceDiagram
    autonumber
    actor C as #lt;client#gt;
    participant S as #lt;service#gt;
    participant G as #lt;external-system#gt;

    Note over C,S: Precondition: every pattern already passed validation in preflight (US-08 flow)
    C->>S: run with optional extra ignore patterns, on the command line or in the configuration file
    S->>S: merge default noise, configuration-file and command-line patterns into one case-sensitive matcher
    loop each sample point
        S->>G: list tree entries and the binary set for new or changed files, attributes pinned to that commit
        G-->>S: entries and binary set
        S->>G: probe small blobs for the large-file pointer header
        G-->>S: pointer files
        S->>S: drop matched paths, binary files, pointer files, symlinks and submodules
        alt a path's name is not valid UTF-8
            S->>S: skip that path and count it, never blamed or counted
        end
    end
    S->>S: record the patterns in effect, the number of files excluded as binary and the number of names skipped
    Note over C,S: Postcondition: no noise file adds lines to any table or chart, and the report lists the patterns in effect, the team lead's own included, plus the binary count and, when any, the skipped-name count
```

### US-04 — Compute composition over time

```mermaid
sequenceDiagram
    autonumber
    actor C as #lt;client#gt;
    participant S as #lt;service#gt;
    participant G as #lt;external-system#gt;

    Note over S,G: Precondition: complete history available locally, counted-entry filter built
    S->>G: list first-parent commits from the checked-out commit with commit dates
    G-->>S: timeline
    S->>S: pick one sample point per UTC month, from the first commit's month to the checked-out commit's month
    opt a month with no commit on the analysed history
        S->>S: reuse the last earlier commit as that month's sample point, so the timeline has no gap
    end
    loop each sample point, oldest to newest
        S->>G: list paths touched since the previous point, merges diffed against their first parent
        G-->>S: touched set
        S->>G: blame only new, touched or blob-changed counted paths
        G-->>S: commit to line count per path
        S->>S: carry over the other paths, aggregate, assert equal totals
        S-->>C: progress line at least every 10 s
    end
    S->>S: build monthly views, and yearly views from each year's December or latest point, never a sum
    S->>S: mark a last year that ends before December as incomplete
    S->>S: keep ten series (current by latest value, then departed by peak) and group the rest into others
    Note over C,S: Postcondition: four precomputed views (monthly or yearly, file type or author) in the report model, totals equal at every point
```

### US-04 — Read the line chart

```mermaid
sequenceDiagram
    autonumber
    actor U as #lt;user#gt;
    participant UI as #lt;ui#gt;

    Note over U,UI: Precondition: the report file is written and opened offline
    U->>UI: open the line chart
    UI-->>U: monthly by file type, one point per month up to the checked-out commit's month
    U->>UI: switch to yearly
    UI->>UI: select the precomputed yearly view, nothing recomputed
    UI-->>U: one point per year, the last year marked incomplete when it ends before December
    U->>UI: switch the series to authors
    UI->>UI: select the precomputed author view
    UI-->>U: ten named authors by D5 (current authors by latest lines, then departed authors by peak), plus others when more remain
    Note over U,UI: Postcondition: switching changes only the view, the report file is unchanged
```

### US-05 — Read the stacked-column chart

```mermaid
sequenceDiagram
    autonumber
    actor U as #lt;user#gt;
    participant UI as #lt;ui#gt;

    Note over U,UI: Precondition: the report file is written and opened offline
    U->>UI: open the stacked-column chart
    UI-->>U: one column per month stacked by file type, column height equal to total surviving lines
    U->>UI: switch to yearly or to authors
    UI->>UI: select the same precomputed view the line chart uses
    UI-->>U: redrawn columns, the ten D5 series plus others, the incomplete last year marked
    Note over U,UI: Postcondition: both charts show the same figures for the same view
```

### US-06 — Merge one person's aliases

```mermaid
sequenceDiagram
    autonumber
    participant S as #lt;service#gt;
    participant G as #lt;external-system#gt;

    Note over S,G: Precondition: the alias list was read and found conflict-free in preflight (US-08 flow)
    S->>G: one log pass over every reachable commit, mailmap pinned to the checked-out commit
    G-->>S: per commit, the raw author address and the mailmap-applied identity
    S->>S: apply the alias list on top of the mailmap
    alt alias list and mailmap assign one address to different people
        S->>S: the alias list wins, record the override for the report
    else only the repository mailmap merges the addresses
        S->>S: one author, with nothing configured by the team lead
    else only the alias list merges the addresses
        S->>S: one author, under the name the alias list gives
    end
    S->>S: key each author by lower-cased email, attribute blamed lines through their commit
    Note over S,G: Postcondition: one row and one series per person, overrides listed in the report, analysed repository unchanged
```

### US-07 — Read the numbers as composition

```mermaid
sequenceDiagram
    autonumber
    actor U as #lt;user#gt;
    participant UI as #lt;ui#gt;

    Note over U,UI: Precondition: the report is opened in a browser with no network
    UI->>UI: apply the content security policy, block every external or injected resource
    UI-->>U: first screen with the internal-use notice about names and email addresses
    U->>UI: read the file-type and author tables
    UI-->>U: rows largest first with counts, shares, author name and email, the commit and its date
    U->>UI: read the author table and the author charts
    UI-->>U: framing beside each, a line counts for its last changer, figures describe composition, not productivity
    opt repository text contains markup or script
        UI-->>U: shown as plain text exactly as written, nothing runs
    end
    Note over U,UI: Postcondition: nothing outside the report file was loaded
```

### US-08 — Stop clearly when the input can't be analysed

```mermaid
sequenceDiagram
    autonumber
    actor C as #lt;client#gt;
    participant S as #lt;service#gt;
    participant G as #lt;external-system#gt;
    participant D as #lt;data-store#gt;

    Note over C,D: Precondition: none, preflight runs before any history is read, cheapest check first
    C->>S: run with clone path, options, optional configuration file and patterns
    alt configuration file missing, unreadable or not understood
        S->>D: read the configuration file
        D-->>S: not found, not permitted or invalid
        S-->>C: stop, name the file and what is wrong
    else ignore pattern invalid or starting with an exclamation mark
        S-->>C: stop, name the pattern and why
    else alias list maps one address to two people
        S-->>C: stop, name the address and both people
    else version-control tool missing, unreachable or too old
        S->>G: probe availability and version
        G-->>S: not found or too old
        S-->>C: stop, the tool must be installed and reachable
    else clone not readable with the team lead's own permissions
        S-->>C: stop, name the location that could not be read
    else folder is not a clone, has no commits or is bare
        S->>G: probe the folder
        G-->>S: not a clone, empty or bare
        S-->>C: stop, not an analysable clone and why
    else clone is shallow or partial
        S->>G: probe history and content completeness
        G-->>S: shallow or partial
        S-->>C: stop, the full history and contents are needed locally, and how to complete the clone
    else output location inside the analysed repository
        S-->>C: stop, it never writes into the repository, ask for a location outside it
    else output location not writable
        S->>D: probe the output folder
        D-->>S: not permitted
        S-->>C: stop, name the location that could not be written
    else every check passes
        S->>S: continue with the US-01 flow
    end
    Note over C,D: Postcondition on every stop: one error line, a mapped exit code, no report written, existing report and analysed repository untouched
```

**AC coverage (sequences stage).**

| AC | Shown in |
|---|---|
| AC-01 | US-01 flow (path printed), US-07 flow (offline open under the content security policy) |
| AC-02 | US-01 flow, success branch (existing file replaced and reported) |
| AC-02b | US-01 flow, failure branch |
| AC-02c | US-08 flow, output-inside-repository branch |
| AC-03 | US-02 flow (tables built), US-07 flow (tables read) |
| AC-03b | US-02 flow, file-type classification step |
| AC-04 | US-02 flow totals branch, US-04 compute flow (every sample point) |
| AC-05 | US-03 flow |
| AC-06 | US-03 flow (team lead's patterns merged and listed) |
| AC-07 | US-08 flow, ignore-pattern branch |
| AC-08 | US-04 compute flow (month range), US-04 line-chart flow (switches) |
| AC-09 | US-04 compute flow (yearly from December), US-04 line-chart flow |
| AC-09b | US-04 compute flow (incomplete last year), US-04 line-chart flow |
| AC-10 | US-04 compute flow, month-with-no-commit option |
| AC-11 | US-04 compute flow (top ten plus others), US-04 line-chart and US-05 flows |
| AC-12 | US-05 flow |
| AC-13 | US-06 flow, mailmap-only branch |
| AC-14 | US-06 flow, alias-list-only branch |
| AC-15 | US-08 flow, alias-conflict branch |
| AC-15b | US-06 flow, override branch |
| AC-16 | US-07 flow (notice and framing) |
| AC-16b | US-07 flow, markup-or-script option |
| AC-17 | US-08 flow, not-an-analysable-clone branch |
| AC-17b | US-01 flow (subfolder or linked working copy resolved to the root) |
| AC-18 | US-08 flow, shallow-or-partial branch |
| AC-19 | US-08 flow, read and write permission branches. The «never asks for, stores or uses other credentials» part is non-runtime: the tool has no sign-in or credential path at all (§8 Authentication) |
| AC-20 | US-08 flow, version-control-tool branch |
| AC-21 | US-01 flow postcondition. Enforced by the isolated, read-only git environment (§8 Git process isolation) |
| AC-22 | US-08 flow, configuration-file branch |

**Flags from the sequences stage (for `design` to reconcile, no ADR needed):**
- The three seed flows above use the §5 container names (`lcc CLI`, `git CLI`, `Report`). The per-story flows map them to the generic vocabulary as stated above. Both describe the same runtime.
- `<data-store>` stands for the local filesystem, which §5 shows as two things: the configuration file container and the output folder the report is written to. There is no database. The only persist step in any flow is the report file (US-01), so no flow implies a schema, an entity or an index.
- The report flows have no `<service>` behind `<ui>`. The report is static, and its views are precomputed (ADR-0006), so there is nothing to call at viewing time.

## 7. Deployment view

`lcc` runs as one short-lived Node 24 process on the team lead's own machine, started from a terminal. It has no server, no replicas and no scheduler. The package is `private`, so it is installed from source: clone the tool, `npm ci`, `npm run build`, then run the `lcc` bin, for example through `npm link`. Its runtime dependencies are `chart.js`, whose UMD file is read at render time (repo ADR-0004), and `ignore` (ADR-0004). The machine needs `git` on PATH. The process spawns up to *jobs* `git` child processes at a time for blame; the default is the number of available CPUs (§8). It writes exactly one file the team lead sees, the report, outside the analysed repository; besides that it creates only temporary folders in the system temporary directory (the empty work tree, and a folder holding the committed `blame.ignoreRevsFile` copies when the repository configures any) and one temporary file beside the report, all removed at the end of the run (§8).

**Monitoring:**
- Progress on stderr: one line naming the phase, with done/total counts (sample points, paths to blame) in the sampling phase, refreshed at least every 10 s (spec §6; contracts/cli.md §5). The final report path goes to stdout.
- Failures print one `lcc: …` line on stderr with a mapped exit code. `--verbose` adds the stack of an unexpected error and per-phase timings.
- There is no telemetry, because the tool has no network access.

**Scaling thresholds:**
- The report size is bounded by the precomputed views: 4 views × ≤ 11 series × ≤ 72 periods, plus the full tables. The target is ≤ 5 MB at 72 sample points × 100 authors × 50 file types (spec §6).
- Blame work is about the counted files at the first sample point plus the files changed per month (ADR-0002). Memory grows with paths × distinct commits per path, plus one identity row per reachable commit (ADR-0003).
- The acceptable full-history runtime and the target repository's size are not yet known. If the recon pass shows the run is too slow, roadmap step 6 picks a lever: sparser sampling, reuse across runs, or a limited window (§11).

## 8. Crosscutting concepts

| Concept | Convention | Where defined |
|---|---|---|
| Error handling | Every expected failure is `new AppError(code, message)`, with one stderr line naming the file, pattern, address or location and the reason. New codes cover usage, configuration file, ignore pattern, alias conflict, git missing, git too old (naming the found and the required version), not an analysable clone (not a clone, bare, no commits), incomplete clone (shallow, partial), output inside the repository, permission denied (read or write), git command failed, and internal totals mismatch. Exit-code numbers are part of the CLI contract, fixed by `api` in `contracts/cli.md` | `src/shared/errors.ts`; CLAUDE.md §Conventions |
| Fail-closed order | Preflight runs before any history is read, cheapest first: arguments → configuration file → ignore patterns and alias list → `git` reachable → `git` version at least the supported minimum → repository folder exists and is readable with the team lead's own permissions (else `PERMISSION_DENIED` naming the first unreadable location) → repository root, bare, empty, shallow, partial → output location outside the repository and writable. The first failure stops the run | `src/pipeline` (ADR-0005), §4 choice 5 |
| Temporary files | Three kinds, never inside the analysed repository: one empty temporary folder in the operating system's temporary directory, used as the empty work tree for the identity pass (ADR-0003) and the binary check (it also holds the binary check's shadow git directory), created once per run; a second temporary folder holding the committed copies of the `blame.ignoreRevsFile` files, only when the repository configures any; and the report's temporary file next to the target (`.lcc-<16 hex>.tmp`, fixed length). All are removed when the run ends, on success, failure or interrupt, and none is created after that | `src/git`, `src/cli`, `src/report` |
| Report write | Render completely in memory, write a temporary file in the target folder, rename it over the target; on any failure remove the temporary file and leave the target untouched (AC-02, AC-02b) | `src/report` |
| Git process isolation | Argument arrays only, never a shell. The environment switches off the team lead's global and system configuration (`GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, as in `test/helpers/tempRepo.ts`) and the personal and system attribute files (`XDG_CONFIG_HOME=/dev/null`, `GIT_ATTR_NOSYSTEM=1`), turns optional locks off, disables lazy fetching (a second guard after the partial-clone refusal), and passes `-c core.fsmonitor=false`. Only read-only plumbing runs (repository probes, rev-list, log, ls-tree, diff with `--no-textconv --no-ext-diff`, blame, cat-file); nothing that runs hooks. The repository's own local configuration still applies (spec §1), with two exceptions: its attribute sources (`.git/info/attributes`, a local `core.attributesFile`) never reach the binary check, and `blame.ignoreRevsFile` is honoured only through the files' committed copies (contracts/cli.md §8) | `src/git` |
| Counted entries | Regular files only, by tree mode (no symlinks, no submodules). Large-file-storage pointers are found by probing only small blobs for the pointer header. Binary files are those git's own numstat marks as binary, evaluated for paths whose blob is new or changed at the sample point, and for every path when a committed `.gitattributes` changed since the previous point (review H-13). That check runs with an empty work tree and the attribute source pinned to the sample point's commit (`--attr-source` / `GIT_ATTR_SOURCE`), so only committed `.gitattributes` affect it, never uncommitted edits (AC-21). It runs against a shadow git directory, made once per run inside the empty work tree, that reads the repository's objects through `objects/info/alternates` and holds no `info/`, with `core.attributesFile` set to the null device, so `.git/info/attributes` and a repository-local `core.attributesFile` never apply either (review G-06). Its configuration holds only the object format and the repository's own `core.bigFileThreshold` and `diff.<driver>.binary` values, so those still mark files binary as `git diff --numstat` in the repository does (review H-03, H-15). A path whose name is not valid UTF-8 is skipped and counted, never blamed (AC-05). Ignore patterns go through one case-sensitive matcher (ADR-0004). Blank lines count | `src/analysis`, `src/git` |
| Identity / IDs | No generated IDs. Identity is commit SHA, path, and author key = lower-cased email after mailmap (pinned to the checked-out commit) and alias list (ADR-0003) | §4, ADR-0003 |
| Time | Sample points use each commit's committer date in UTC; a month runs from the first instant of its UTC calendar month to the last. No clock is read in `analysis`, and the report carries no run timestamp | `src/analysis` |
| Determinism | Same clone gives the same report: personal git settings are off, ordering is "largest first, ties by key ascending", numbers use one fixed format (not the system locale), and nothing time-of-run enters the report | §4 choice 6 |
| Totals invariant | At every sample point and at the checked-out commit, file-type total = author total = overall total. It is unit-tested in `analysis` and asserted again before rendering; a mismatch is an internal error and nothing is written | `src/analysis`, `src/pipeline` |
| Untrusted content in the report | All repository-derived text is escaped by one helper before entering HTML. The embedded JSON is serialised with `<`, `>`, `&` and line separators escaped so it cannot close its `<script>` element. Chart labels are drawn on canvas by Chart.js. A content security policy meta tag sets `default-src 'none'` and allows only the report's own inline scripts and styles by hash, so no external resource or injected script can load (AC-01, AC-16b, offline NFR) | `src/report` |
| Personal data | Names and emails appear only in the author table, the author charts and the alias-override notes. The first screen carries the internal-use, personal-data notice, and every per-author table and chart carries the composition framing (AC-16) | `src/report` |
| Concurrency | One bounded pool of `git blame` child processes. The default size is the number of available CPUs, overridable by a flag the `api` stage names. Blame output is streamed and reduced to commit → line count as it arrives | `src/git`, `src/pipeline` |
| Progress / logging | For the whole run, once it has lasted 10 s, a progress line (phase, done/total) is updated at least every 10 s (spec §6), targeting every 5 s. `src/pipeline` emits the progress events on that cadence (unit-tested with a fake clock, ADR-0005), `src/cli` prints them to stderr, and the result path goes to stdout. There is no other logging; `--verbose` adds stacks and phase timings | `src/pipeline`, `src/cli` |
| Authentication / authorisation | None added. The tool acts with the team lead's own file permissions; read or write refusals map to the permission-denied error naming the path (AC-19) | — |
| Internationalisation | N/A. The report text is English only; repository text is shown as written | — |
| Events | N/A. In-process function calls along the pipeline; no events or queues | repo ADR-0002 |

## 9. Architecture decisions

| # | Title | Status | Section |
|---|---|---|---|
| 0001 | Build the CLI and the generated report as two surfaces | Accepted | §4 |
| 0002 | Re-blame only paths touched since the previous sample point | Accepted | §4 |
| 0003 | Resolve authors per commit from one mailmap-pinned log pass | Accepted | §4 |
| 0004 | Match ignore patterns in-process with the `ignore` library | Accepted | §4 |
| 0005 | Orchestrate the run in an application-layer `src/pipeline` module | Accepted | §5 |
| 0006 | Precompute every chart view in the analysis core | Accepted | §5 |
| 0007 | Use a JSON configuration file | Accepted | §5 |

ADR files live under `docs/features/lines-code-counter/adr/NNNN-<title>.md`. The repo-level foundation decisions (repo ADR-0001…0004 in `docs/adr/`) are inherited constraints (§2), not part of this table.

## 10. Quality requirements

**QG-1. Trustworthy figures**
- **When:** the built CLI runs against a scripted fixture repository with known authors and dates, containing merges, a rename, a delete-and-re-add and a revert. It runs once without and once with a hostile personal version-control configuration.
- **Then:** «100% match: per-file line counts at a commit equal the version-control tool's plain last-changer attribution for that file and commit (no whitespace-ignoring, no moved/copied-line detection, the analysed repository's own settings only)»; both runs give identical figures. And «file-type total = author total = overall total at the checked-out commit and at every sample point, 100% of reports».
- **How verify:** integration test on the fixture with and without the hostile configuration (spec §6). An equivalence integration test compares the incremental walk with naive per-point blame on the same fixture (ADR-0002). An identity integration test uses a dirty working-folder `.mailmap` and an alias-list override (ADR-0003). Unit tests cover the aggregation and views, and the in-run totals check fails the run on a mismatch.

**QG-2. Safe to run and to open**
- **When:** the CLI runs against a fixture clone with uncommitted changes, on success and on each failure path. The written report is then opened. The fixture's paths, author names and commit messages contain markup and script.
- **Then:** «0 changes to the analysed repository's refs, working folder and configuration per run». «0 resources loaded from outside the report file when it is opened». The repository-derived markup is shown as plain text and nothing from it runs.
- **How verify:** an integration test compares the repository state before and after each run (spec §6). An automated check asserts that the written report references no external address and carries the content security policy. A browser-level test opens the injection fixture's report and asserts the text renders literally and no injected script ran. Before each release, the report is opened manually with the network disabled (spec §6).

**QG-3. Feasible on a large, long-lived history**
- **When:** a run lasts longer than 10 s, and a report is generated for the largest planned shape.
- **Then:** «a progress line updated at least every 10 s during a run longer than 10 s». Report size «≤ 5 MB for 72 monthly sample points × 100 authors × 50 file types». Runtime on the target repository: «TBD, see §8» (spec §6; tracked in §11).
- **How verify:** an integration test with a slowed fixture asserts the progress cadence. A generation test on synthetic aggregates of that size asserts the file size. A manual run on a large repository, and the timed recon run on the target repository, close the runtime question (spec §6, §8).

## 11. Risks and technical debt

| Risk / debt | Severity | Mitigation | Owner |
|---|---|---|---|
| Open architectural decision: acceptable full-history runtime and the target repository's size (spec §8) | Open question | Resolve before roadmap step 6 starts, with recon numbers wanted before `/sdd:tasks`: first-parent commit count, tracked-file count, and a timed run of the history walk. If too slow, step 6 picks sparser sampling, reuse across runs or a limited window, each changing AC-08, AC-10 and the monthly sampling deliberately | Serhii Serdiuk |
| The incremental re-blame equivalence (ADR-0002) misses an edge case, so figures differ from naive blame | Medium | A dedicated equivalence integration test (merges with and without net change, rename, delete-and-re-add, revert, side-branch edits); keep naive per-point blame as a test oracle | Serhii Serdiuk |
| Mailmap pinning (empty work tree + `mailmap.blob`, ADR-0003) and attribute pinning for the binary check (`--attr-source`, §8) depend on git behaviour that may differ on the minimum supported git | Medium | Integration tests with a dirty `.mailmap` and a dirty `.gitattributes`; pin the minimum git version at implement and check it in the preflight (§8) | Serhii Serdiuk |
| Memory on a very large history: the commit → identity table plus the carried per-path counts | Medium | Measure in the recon run; the per-path state is commit → count, not per-line; revisit in step 6 if needed | Serhii Serdiuk |
| The `ignore` library diverges from git for a pattern the team lead relies on | Low | Unit tests pin the default noise patterns and common user patterns; case-sensitive mode avoids the library's documented divergences. Using a library here is within the «never re-implement git» rule as scoped in §1 Decision overrides | Serhii Serdiuk |
| Browser-level tests for the report surface (ADR-0001) need a headless browser, a heavy development dependency | Low | `plan-tests` chooses the lightest runner that can open a file and click the switches; keep the browser suite small, with logic covered by `analysis` unit tests (ADR-0006) | Serhii Serdiuk |
| The report, which carries contributors' names and emails, is passed outside the team or read as a ranking | Medium | First-screen internal-use notice and composition framing next to every per-author view (AC-16); light security review in `review` (spec §6.1) | Serhii Serdiuk |
| One failing `git blame` (corrupt object, huge file) fails the whole run | Low | It is a deliberate fail-closed choice (no partial report, AC-19); the error names the path and the sample point | Serhii Serdiuk |
| ~~Brownfield drift: `docs/architecture-map.md` (reflects `58d6c77`, before the scaffold) and `CLAUDE.md` do not list `src/pipeline`~~ **Closed** (review H-13): both now list `src/pipeline` (architecture-map.md module table, CLAUDE.md module layout) | Low | Done with ADR-0005; re-run `/sdd:survey` after the first feature lands | Serhii Serdiuk |

**Accepted debt (acceptable in v1, plan to fix later):**
- No reuse of results across runs: every run walks the full history again. This is a roadmap step 6 lever (spec §1).
- Bulk-change commits (mass reformatting, codemods) are not filtered; only a repository's own blame ignore-revisions setting applies (spec §3).
- The report carries no "generated at" timestamp, so the same clone gives a byte-identical report; the commit and its date identify what the report describes (AC-03).

## 12. Glossary

| Term | Meaning |
|---|---|
| analysed repository | The local clone the team lead points the tool at. It is only read, never changed (CONTEXT.md) |
| team lead | The person who runs the tool and reads the report (CONTEXT.md) |
| surviving line | A line, blank lines included, that exists in a counted regular file at a given commit (CONTEXT.md) |
| author | Whoever last changed a surviving line, after author aliases are merged; keyed by lower-cased email (CONTEXT.md) |
| author alias | One of several names or addresses of the same person, merged by the repository's mailmap or the team lead's alias list (CONTEXT.md) |
| composition | How surviving lines divide by file type and by author at a point in time; not a productivity measure (CONTEXT.md) |
| file type | The lower-cased extension after the last dot, or «(no extension)» (CONTEXT.md) |
| sample point | For one calendar month, the first commit met walking back along the first parent whose commit date is on or before the month's end (CONTEXT.md) |
| granularity | Monthly or yearly values on the over-time charts; sampling is always monthly (CONTEXT.md) |
| yearly value | The composition at a year's last sample point, not a sum (CONTEXT.md) |
| ignore pattern | A case-sensitive pattern in ignore-file syntax that removes matching files from every count (CONTEXT.md) |
| noise file | A file that would distort composition: lock files, generated code, build output, vendored code, binaries, images (CONTEXT.md) |
| configuration file | The one JSON file, whose path the team lead passes, holding their ignore patterns and alias list (CONTEXT.md, ADR-0007) |
| report | The one self-contained HTML file the tool writes (CONTEXT.md) |
| touched path | A path changed by at least one first-parent commit between two consecutive sample points, merges diffed against their first parent; only these, newly counted paths and paths whose blob changed are blamed again (ADR-0002, review G-01). *Not in CONTEXT.md — candidate for `/sdd:glossary`* |
| carried counts | The per-path "commit → line count" kept in memory from the previous sample point for paths that were not touched and whose blob is unchanged (ADR-0002). *Not in CONTEXT.md* |
| alias override | A case where the team lead's alias list assigns an address to a different person than the repository's mailmap does; the alias list wins and the report notes it (AC-15b, ADR-0003). *Not in CONTEXT.md* |
| chart view | One precomputed combination of granularity and dimension (file type or author) with at most ten series plus «others» (ADR-0006). *Not in CONTEXT.md* |
| preflight | The ordered fail-closed checks that run before any history is read (§8). *Not in CONTEXT.md* |
