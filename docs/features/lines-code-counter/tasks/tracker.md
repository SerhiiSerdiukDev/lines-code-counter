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
| [T23](./t23-fix-binary-judgement-per-path.md) | Judge binary files at each sample point on their own content, and prove the noise exclusions end to end | infra | Serhii Serdiuk | M | — | done | COMMIT |
| [T24](./t24-skip-non-utf8-paths.md) | Exclude and count paths whose names are not valid UTF-8, and show the count in the report | infra | Serhii Serdiuk | M | T23 | done | COMMIT |
| [T25](./t25-author-series-selection-and-labels.md) | Fill the chart series with current authors first and departed authors by peak, and keep series labels distinct | domain | Serhii Serdiuk | S | — | done | COMMIT |
| [T26](./t26-alias-override-only-on-disagreement.md) | Record an alias override only when the alias list and the mailmap name different people | domain | Serhii Serdiuk | S | — | done | COMMIT |
| [T27](./t27-git-spawn-errors-and-subcommand.md) | Map a git that cannot be started to GIT_MISSING and name the right subcommand in GIT_FAILED | infra | Serhii Serdiuk | S | — | done | COMMIT |
| [T28](./t28-pin-attributes-and-ignore-revs.md) | Shut out personal and system git attributes, and read blame's ignore-revs list from committed history only | infra | Serhii Serdiuk | M | T27 | done | COMMIT |
| [T29](./t29-repository-probe-error-classes.md) | Tell an unreadable repository and dubious ownership apart from "not a git repository" | infra | Serhii Serdiuk | S | T28 | done | COMMIT |
| [T30](./t30-stop-blaming-after-a-failure.md) | Stop taking blame work and reporting progress once one blame has failed | app | Serhii Serdiuk | S | T28 | done | COMMIT |
| [T31](./t31-report-write-mode-and-temp-safety.md) | Keep a replaced report's permissions, create new ones private, and make the temp-file write safe | infra | Serhii Serdiuk | M | — | done | COMMIT |
| [T32](./t32-empty-report-and-chartjs-licence.md) | Explain an empty report instead of drawing blank charts, and carry Chart.js's full licence | ui | Serhii Serdiuk | S | T24 | done | COMMIT |
| [T33](./t33-browser-suite-and-chart-accessibility.md) | Make the browser suite order-independent, cover the missing switch paths and give the charts accessible labels | tests | Serhii Serdiuk | M | T25, T32 | done | COMMIT |
| [T34](./t34-end-to-end-stops-and-traceability.md) | Run every US-08 stop on the built CLI with the read-only check, and close the AC-07 and git-minimum documentation gaps | tests | Serhii Serdiuk | M | T29, T31 | done | COMMIT |
| [T35](./t35-re-blame-names-with-newline-or-bom.md) | Re-blame changed files whose names start with a newline or a byte-order mark | infra | Serhii Serdiuk | S | — | done | COMMIT |
| [T36](./t36-spawn-sync-errors.md) | Map ENOTDIR and ELOOP thrown synchronously by spawn to GIT_MISSING | infra | Serhii Serdiuk | S | T35 | done | COMMIT |
| [T37](./t37-unreadable-locations-are-permission-denied.md) | Report a repository folder that cannot be entered and an unreadable HEAD, objects or refs as PERMISSION_DENIED | infra | Serhii Serdiuk | M | T36 | done | COMMIT |
| [T38](./t38-ignore-revs-all-values-and-settled-up-front.md) | Pin every configured ignore-revs file, resolve a committed symlink, and settle the pinning before the walk | infra | Serhii Serdiuk | M | T37 | done | COMMIT |
| [T39](./t39-shut-out-repository-local-attributes.md) | Keep .git/info/attributes and a repository-local core.attributesFile from changing the figures | infra | Serhii Serdiuk | M | T38 | done | COMMIT |
| [T40](./t40-fixed-length-temp-name.md) | Write the report through a fixed-length temp name and map ENAMETOOLONG, EDQUOT and EFBIG | infra | Serhii Serdiuk | S | — | done | COMMIT |
| [T41](./t41-legend-dash-and-palette-contrast.md) | Show each line series' dash in the legend and replace the two faint palette colours | ui | Serhii Serdiuk | S | — | done | COMMIT |
| [T42](./t42-inertness-after-every-browser-test.md) | Check every browser test for inertness, not only the first page load | tests | Serhii Serdiuk | S | T41 | done | COMMIT |
| [T43](./t43-end-to-end-proof-gaps.md) | Close the end-to-end proof gaps for AC-02c, AC-13, AC-14, AC-15 and AC-17, and fix the AC claims | tests | Serhii Serdiuk | M | T38 | done | COMMIT |
| [T44](./t44-progress-cadence-measurement.md) | Measure the progress cadence on a slowed built-CLI run, opt-in and on a schedule | tests | Serhii Serdiuk | S | T43 | done | COMMIT |
| [T45](./t45-contract-and-document-alignment.md) | Bring cli.md, sad.md, data-model.md and test-plan.md in line with the follow-up behaviour | docs | Serhii Serdiuk | M | T35, T36, T37, T38, T39, T40, T41, T42, T43, T44 | done | COMMIT |

**Total:** 45 tasks (T23–T34 are review follow-ups from `_review/review-2026-12-05.md`, T35–T45 from `_review/review-2026-12-06.md`), ~33 person-days (S = ½ day, M = L = 1 day; every task ≤ 1 day).
