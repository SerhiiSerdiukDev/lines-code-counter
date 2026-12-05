# Tracker — lines-code-counter

> Status of every task in the epic. `implement` updates **Status** and **Step** after every
> subagent it runs (and commits them with the task), so this table shows where the run is right now.
> Status: `todo` · `in_progress` · `blocked` · `review` · `done`.
> Step: `SELECT` · `RED` · `GREEN` · `REFACTOR` · `GATE` · `REVIEW` · `COMMIT` (`—` before the task starts).
> A `blocked` row carries its reason in Step, e.g. `GATE — lint red after 3 retries`.

| # | Task | Layer | Owner | Estimate | Blocked by | Status | Step |
|---|---|---|---|---|---|---|---|
| [T1](./t01-shared-error-codes-and-types.md) | Register every CLI error code with its exit number, the shared value types and the runtime dependencies | domain | Serhii Serdiuk | S | — | done | COMMIT |
| [T2](./t02-config-file-and-alias-list.md) | Parse and shape-validate the JSON configuration file and reject alias-list conflicts | domain | Serhii Serdiuk | M | T1 | done | COMMIT |
| [T3](./t03-ignore-patterns.md) | Define the default noise patterns, validate ignore patterns and merge all sources with their origin | domain | Serhii Serdiuk | S | T1 | done | COMMIT |
| [T4](./t04-cli-arguments-and-options.md) | Parse the lcc command line into RunOptions, resolve the report path and read the configuration file bytes | ports | Serhii Serdiuk | M | T1 | done | COMMIT |
| [T5](./t05-analysis-file-type-and-counted-entries.md) | Classify file types and decide which tree entries are counted | domain | Serhii Serdiuk | S | T1 | done | COMMIT |
| [T6](./t06-analysis-identity-resolution.md) | Resolve each commit to one author by mailmap plus alias list and record alias overrides | domain | Serhii Serdiuk | S | T1 | done | COMMIT |
| [T7](./t07-analysis-sample-points.md) | Select one sample point per UTC month along the first-parent timeline, with no gaps | domain | Serhii Serdiuk | S | T1 | done | COMMIT |
| [T8](./t08-analysis-composition-and-tables.md) | Aggregate per-path line counts into the composition at a sample point, assert equal totals and build the current tables | domain | Serhii Serdiuk | M | T1 | done | COMMIT |
| [T9](./t09-analysis-chart-views-and-report-model.md) | Precompute the four chart views and define the ReportModel consumed by the report | domain | Serhii Serdiuk | M | T7, T8 | done | COMMIT |
| [T10](./t10-git-runner-and-repository-probes.md) | Build the isolated git process runner and the preflight probes for git and the repository | infra | Serhii Serdiuk | L | T1 | done | COMMIT |
| [T11](./t11-git-history-queries.md) | Read the first-parent timeline, the mailmap-pinned identity pass and the touched paths per interval | infra | Serhii Serdiuk | M | T10 | done | COMMIT |
| [T12](./t12-git-snapshot-and-blame.md) | List tree entries, detect binary and LFS-pointer files, and stream blame into commit-to-line counts | infra | Serhii Serdiuk | M | T10 | done | COMMIT |
| [T13](./t13-pipeline-ports-and-preflight.md) | Declare the pipeline ports and run the fail-closed preflight in the fixed order | app | Serhii Serdiuk | M | T2, T3, T4 | done | COMMIT |
| [T14](./t14-pipeline-incremental-walk.md) | Walk the sample points with incremental re-blame, emit progress and assemble the ReportModel | app | Serhii Serdiuk | L | T5, T6, T9, T13 | done | COMMIT |
| [T15](./t15-report-shell-escaping-and-notices.md) | Render the report shell: escaping, the embedded JSON block, the content security policy, the header and the notices | ui | Serhii Serdiuk | M | T9 | done | COMMIT |
| [T16](./t16-report-tables-and-run-settings.md) | Render the composition tables, the ignore patterns in effect, the binary count and the alias overrides | ui | Serhii Serdiuk | S | T15 | done | COMMIT |
| [T17](./t17-report-charts-and-view-switcher.md) | Inline Chart.js and render the line and stacked-column charts with their view switches | ui | Serhii Serdiuk | M | T15 | done | COMMIT |
| [T18](./t18-report-render-and-atomic-write.md) | Assemble the report document and write it atomically with the output adapter | infra | Serhii Serdiuk | M | T16, T17 | done | COMMIT |
| [T19](./t19-wire-the-composition-root.md) | Wire main.ts: adapters, preflight, run, progress printing, result lines and docs for src/pipeline | wiring | Serhii Serdiuk | M | T4, T10, T11, T12, T14, T18 | done | COMMIT |
| [T20](./t20-tests-figure-fidelity.md) | Prove figure fidelity end to end: incremental equals naive blame, hostile config, mailmap and alias cases, determinism | tests | Serhii Serdiuk | M | T19 | done | COMMIT |
| [T21](./t21-tests-safety-and-read-only.md) | Prove the run is safe: repository unchanged on every path, existing report kept on failure, offline and injection-proof output | tests | Serhii Serdiuk | M | T19 | done | COMMIT |
| [T22](./t22-tests-report-in-the-browser.md) | Open the generated report in a headless browser and prove the switches, the marks and that nothing injected runs | tests | Serhii Serdiuk | M | T19 | done | COMMIT |

**Total:** 22 tasks, ~19 person-days (S = ½ day, M = L = 1 day; every task ≤ 1 day).
