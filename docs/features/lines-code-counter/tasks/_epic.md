# Epic — lines-code-counter

> **Spec:** [spec.md](../spec.md) · **Design:** [sad.md](../sad.md) · **Data model:** [data-model.md](../data-model.md) · **API:** [contracts/cli.md](../contracts/cli.md) (no `openapi.yaml`: surfaces are `cli` + `web-frontend`) · **ADRs:** [adr/](../adr/)

## Goal

Ship the first version of `lcc` (roadmap steps 2–5): one command against a complete local clone writes one offline HTML report that shows how the surviving lines divide by file type and by author at the checked-out commit, and how that composition changed month by month and year by year as a line chart and a stacked-column chart (spec §2). The figures must be trustworthy: noise excluded, aliases merged, totals equal at every point, read-only to the clone. The report must read as codebase composition, not a ranking of people.

## Scope

- **In:** `src/shared` (error codes, value types), `src/config` (config file, ignore patterns, alias list, options), `src/cli` (arguments, composition root, progress printing), `src/git` (isolated runner, probes, history, snapshot, blame), `src/analysis` (file type, counted entries, identity, sample points, composition, chart views), new `src/pipeline` (ports, preflight, incremental walk — ADR-0005), `src/report` (shell, tables, charts, atomic write), the fidelity / safety / browser test suites, and the `CLAUDE.md` + architecture-map update for `src/pipeline`.
- **Out (spec §3):** hosted service or dashboard; CI/static-site publishing; ranking developers; churn metrics; cloning or fetching; filtering bulk-change commits. Also out: roadmap step 6 (scale levers — sparser sampling, reuse across runs, limited window), which stays open in spec §8 / sad §11.

## Task map

Same DAG as [tasks.json](../tasks.json). Waves are the longest-path depth; tasks inside one wave can run in parallel unless their lanes overlap (none do — barrels are left to T19).

```mermaid
flowchart LR
    subgraph W1["Wave 1"]
        T1["T1 · domain<br/>Register every CLI error code with…"]
    end
    subgraph W2["Wave 2"]
        T2["T2 · domain<br/>Parse and shape-validate the JSON configuration…"]
        T3["T3 · domain<br/>Define the default noise patterns"]
        T4["T4 · ports<br/>Parse the lcc command line into…"]
        T5["T5 · domain<br/>Classify file types and decide which…"]
        T6["T6 · domain<br/>Resolve each commit to one author…"]
        T7["T7 · domain<br/>Select one sample point per UTC…"]
        T8["T8 · domain<br/>Aggregate per-path line counts into the…"]
        T10["T10 · infra<br/>Build the isolated git process runner…"]
    end
    subgraph W3["Wave 3"]
        T9["T9 · domain<br/>Precompute the four chart views and…"]
        T11["T11 · infra<br/>Read the first-parent timeline"]
        T12["T12 · infra<br/>List tree entries"]
        T13["T13 · app<br/>Declare the pipeline ports and run…"]
    end
    subgraph W4["Wave 4"]
        T14["T14 · app<br/>Walk the sample points with incremental…"]
        T15["T15 · ui<br/>Render the report shell: escaping"]
    end
    subgraph W5["Wave 5"]
        T16["T16 · ui<br/>Render the composition tables"]
        T17["T17 · ui<br/>Inline Chart.js and render the line…"]
    end
    subgraph W6["Wave 6"]
        T18["T18 · infra<br/>Assemble the report document and write…"]
    end
    subgraph W7["Wave 7"]
        T19["T19 · wiring<br/>Wire main.ts: adapters"]
    end
    subgraph W8["Wave 8"]
        T20["T20 · tests<br/>Prove figure fidelity end to end:…"]
        T21["T21 · tests<br/>Prove the run is safe: repository…"]
        T22["T22 · tests<br/>Open the generated report in a…"]
    end
    T1 --> T2
    T1 --> T3
    T1 --> T4
    T1 --> T5
    T1 --> T6
    T1 --> T7
    T1 --> T8
    T7 --> T9
    T8 --> T9
    T1 --> T10
    T10 --> T11
    T10 --> T12
    T2 --> T13
    T3 --> T13
    T4 --> T13
    T5 --> T14
    T6 --> T14
    T9 --> T14
    T13 --> T14
    T9 --> T15
    T15 --> T16
    T15 --> T17
    T16 --> T18
    T17 --> T18
    T4 --> T19
    T10 --> T19
    T11 --> T19
    T12 --> T19
    T14 --> T19
    T18 --> T19
    T19 --> T20
    T19 --> T21
    T19 --> T22
```

## Tasks

See [tracker.md](./tracker.md) for status. Machine contract: [tasks.json](../tasks.json).

| # | Task | Layer | Blocked by | DoD (short) |
|---|---|---|---|---|
| [T1](./t01-shared-error-codes-and-types.md) | Register every CLI error code with its exit number, the shared value types and the runtime dependencies | domain | — | errors.test.ts proves every ErrorCode maps to its cli.md §6 exit number and quoteForTerminal escapes control characters; chart.js and ignore are runtime dependencies. |
| [T2](./t02-config-file-and-alias-list.md) | Parse and shape-validate the JSON configuration file and reject alias-list conflicts | domain | T1 | Unit tests prove every cli.md §4.1 shape rule yields CONFIG_INVALID with the exact field path and a duplicated alias address yields ALIAS_CONFLICT naming the address and both people (AC-15, AC-22). |
| [T3](./t03-ignore-patterns.md) | Define the default noise patterns, validate ignore patterns and merge all sources with their origin | domain | T1 | Unit tests prove each cli.md §4.3 rule rejects with IGNORE_PATTERN_INVALID naming pattern, source and rule, the default list covers every AC-05 noise category, and merge order/source is default→config→cli. |
| [T4](./t04-cli-arguments-and-options.md) | Parse the lcc command line into RunOptions, resolve the report path and read the configuration file bytes | ports | T1 | Unit tests prove every cli.md §3 option and USAGE failure, the <repo-name> and default report-path rules (AC-01), repeatable --ignore (AC-06) and the config not-found/unreadable messages (AC-22). |
| [T5](./t05-analysis-file-type-and-counted-entries.md) | Classify file types and decide which tree entries are counted | domain | T1 | Unit tests prove the AC-03b file-type rules and that ignore-matched, binary, LFS-pointer, symlink and submodule entries are not counted (AC-05, AC-06). |
| [T6](./t06-analysis-identity-resolution.md) | Resolve each commit to one author by mailmap plus alias list and record alias overrides | domain | T1 | Unit tests prove mailmap-only merge (AC-13), alias-only merge under the alias name (AC-14) and alias-wins with a recorded override (AC-15b) per the ADR-0003 rule. |
| [T7](./t07-analysis-sample-points.md) | Select one sample point per UTC month along the first-parent timeline, with no gaps | domain | T1 | Unit tests prove one sample point per UTC month from the first commit's month to HEAD's month (AC-08), gap months reuse the previous commit (AC-10), and out-of-order dates cannot reorder the timeline. |
| [T8](./t08-analysis-composition-and-tables.md) | Aggregate per-path line counts into the composition at a sample point, assert equal totals and build the current tables | domain | T1 | Unit tests prove file-type total = author total = overall total with TOTALS_MISMATCH on a broken input (AC-04) and both tables ordered largest first with counts and shares (AC-03). |
| [T9](./t09-analysis-chart-views-and-report-model.md) | Precompute the four chart views and define the ReportModel consumed by the report | domain | T7, T8 | Unit tests prove the four precomputed views satisfy cli.md §9.3 D1–D5: December/HEAD yearly values with the incomplete flag (AC-09, AC-09b), top ten plus others (AC-11) and per-period sums equal totals (AC-04, AC-12). |
| [T10](./t10-git-runner-and-repository-probes.md) | Build the isolated git process runner and the preflight probes for git and the repository | infra | T1 | Integration tests on temp repos prove GIT_MISSING (AC-20), NOT_A_CLONE for non-clone/bare/empty (AC-17), root resolution for subfolder and linked worktree (AC-17b), INCOMPLETE_CLONE for shallow/partial (AC-18) and PERMISSION_DENIED read (AC-19). |
| [T11](./t11-git-history-queries.md) | Read the first-parent timeline, the mailmap-pinned identity pass and the touched paths per interval | infra | T10 | Integration tests prove the first-parent timeline (AC-08), HEAD-pinned mailmap identities unaffected by a dirty .mailmap (AC-13, AC-21) and the per-commit touched-path union. |
| [T12](./t12-git-snapshot-and-blame.md) | List tree entries, detect binary and LFS-pointer files, and stream blame into commit-to-line counts | infra | T10 | Integration tests prove ls-tree modes, git-judged binary detection pinned to the commit's attributes (AC-05, AC-21), LFS pointer detection and streamed blame counts equal to plain git blame. |
| [T13](./t13-pipeline-ports-and-preflight.md) | Declare the pipeline ports and run the fail-closed preflight in the fixed order | app | T2, T3, T4 | Unit tests with fake ports prove the cli.md §7 order with first failure stopping all later checks, OUTPUT_INSIDE_REPO (AC-02c), incomplete-clone refusal before analysis (AC-18) and the unwritable-folder stop (AC-19). |
| [T14](./t14-pipeline-incremental-walk.md) | Walk the sample points with incremental re-blame, emit progress and assemble the ReportModel | app | T5, T6, T9, T13 | Unit tests with a fake GitPort prove the ADR-0002 re-blame set and carry-over, the monthly range and gap months (AC-08, AC-10), the per-point totals check (AC-04), and with a fake clock the 10 s/5 s progress cadence. |
| [T15](./t15-report-shell-escaping-and-notices.md) | Render the report shell: escaping, the embedded JSON block, the content security policy, the header and the notices | ui | T9 | Unit tests prove HTML/JSON escaping of hostile repository text (AC-16b), a hash-based default-src 'none' CSP with zero external references (AC-01), the internal-use notice and composition framing (AC-16) and the analysed-root header (AC-17b). |
| [T16](./t16-report-tables-and-run-settings.md) | Render the composition tables, the ignore patterns in effect, the binary count and the alias overrides | ui | T15 | Unit tests on a literal ReportModel prove both tables with counts, shares and author email (AC-03, AC-03b), the patterns-in-effect list with sources and binary count (AC-05, AC-06) and the alias-override rows (AC-15b). |
| [T17](./t17-report-charts-and-view-switcher.md) | Inline Chart.js and render the line and stacked-column charts with their view switches | ui | T15 | Unit tests on the rendered HTML prove the line and stacked-column chart sections with granularity and dimension toggles, Chart.js inlined once from node_modules, and the switcher script hashed in the CSP (AC-08, AC-09b, AC-11, AC-12 markup). |
| [T18](./t18-report-render-and-atomic-write.md) | Assemble the report document and write it atomically with the output adapter | infra | T16, T17 | Tests prove the synthetic 72×100×50 report is ≤ 5 MB, an existing report is replaced atomically with replaced=true (AC-02), a failed write leaves it byte-identical with no temp file (AC-02b), and an unwritable folder is named (AC-19). |
| [T19](./t19-wire-the-composition-root.md) | Wire main.ts: adapters, preflight, run, progress printing, result lines and docs for src/pipeline | wiring | T4, T10, T11, T12, T14, T18 | Integration tests on the built CLI prove the happy path prints the report path (AC-01), a re-run reports replacement (AC-02), a subfolder resolves to the root (AC-17b) and missing git exits 6 (AC-20); docs list src/pipeline. |
| [T20](./t20-tests-figure-fidelity.md) | Prove figure fidelity end to end: incremental equals naive blame, hostile config, mailmap and alias cases, determinism | tests | T19 | Integration tests on the built CLI prove per-file counts equal naive per-point git blame at every sample point, identical reports under a hostile personal config, dirty .mailmap/.gitattributes, reruns and any --jobs (AC-04, AC-21), and the mailmap/alias/override cases (AC-13, AC-14, AC-15b). |
| [T21](./t21-tests-safety-and-read-only.md) | Prove the run is safe: repository unchanged on every path, existing report kept on failure, offline and injection-proof output | tests | T19 | Integration tests on the built CLI prove the repository state is unchanged after success and every failure path (AC-21), an existing report survives failed runs (AC-02b), the report has no external references (AC-01), hostile text stays literal (AC-16b) and an unwritable folder stops with exit 11 (AC-19). |
| [T22](./t22-tests-report-in-the-browser.md) | Open the generated report in a headless browser and prove the switches, the marks and that nothing injected runs | tests | T19 | A headless-browser test opens generated reports and proves the monthly/yearly and file-type/author switches on both charts (AC-08, AC-12), the incomplete-year mark (AC-09b), top ten plus Others (AC-11) and that injected text never runs (AC-16b). |

**Layers present** (`sad.md` `target_surfaces: [cli, web-frontend]`): `cli` → app · ports, plus the domain / infra / wiring / tests layers the pipeline style needs; `web-frontend` → `ui` (T15–T17). No `screens.md` or `docs/design-system.md` exists, so the `ui` tasks take their content contract from `contracts/cli.md` §9.4 and the reuse rules from `docs/architecture-map.md` §Frontend; T15 creates the shared report primitives. No `migration` layer: `data-model.md` stages zero migrations.

## Risks / Hard rules

- **Read-only to the analysed repo** — no checkout, no worktree changes, no writes into it (CLAUDE.md; AC-21). Enforced in T10–T12, proven in T21.
- **Requires `git` on PATH; never bundle or re-implement git** — the ignore matcher is the tool's own filter, not git data (sad §1 Decision override, ADR-0004).
- **One chart library (Chart.js, inlined UMD), one offline `.html`, vanilla CSS, embedded JSON data, no report build step** (repo ADR-0004) — T15–T18.
- **No network at runtime**; shallow and partial clones refused (AC-18) — T10, T13.
- **Not a productivity tool** — composition framing next to every per-author view and the first-screen internal-use notice (AC-16) — T15–T17.
- **Attribution accuracy 100 %** vs plain `git blame`, identical under a hostile personal git config (spec §6) — T12, T14, proven in T20. Highest-risk item: the ADR-0002 equivalence (sad §11) — T20 keeps naive per-point blame as the oracle.
- **Totals invariant** at every sample point; a mismatch fails the run with nothing written — T8, T9, T14.
- **Minimum git version** is fixed in T10 for the whole adapter (sad §2, §11) and checked in preflight.
- **Open question (spec §8 / sad §11):** target repository size and acceptable runtime are unmeasured — no task targets a runtime; roadmap step 6 owns the levers.
