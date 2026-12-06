---
status: Draft
owner: "Serhii Serdiuk"
reviewers: ["Serhii Serdiuk (implementing engineer)", "Tech Lead"]
updated_at: "2026-12-06"
feature_size: "L"
---

# Test plan — lines-code-counter

`lcc` reads a local clone through the system `git` binary, read-only, and writes one offline HTML report. The report shows the surviving lines at the checked-out commit and at every monthly sample point, split by file type and by author. Every figure must match plain `git blame`, the three totals must be equal, and the report must render untrusted repository text inertly. Surfaces: `cli` and `web-frontend` (sad.md frontmatter `target_surfaces`).

## Levels

`implement` picks the runner for each level from what the repo already uses. Test files mirror `src/` under `test/` (CLAUDE.md §Tests).

| Level | Scope | Strategy (generic — no tool names) |
|---|---|---|
| Unit | Pure logic in `analysis/` and `config/`, the `pipeline/` preflight and walk with fake ports and a fake clock, and the `report/` rendering functions on a literal report model. | In memory, plain data literals, no git and no filesystem. |
| Integration | The `git/` adapter against a real repository, and the `report/` output adapter (probe, atomic write) against a real folder. | A throwaway real git repository built per test with `test/helpers/tempRepo.ts` (fixed author and committer identity, isolated from the global and system git config), plus a throwaway output folder in the OS temp dir. No mocked git. |
| Contract | The two boundaries agreed in `contracts/cli.md`: the §6 exit-code table, and the §9 report data block that the browser script reads. | Check the real error-code map and the real embedded JSON from a fixture run against the agreed table, schema and invariants D1–D5. No hand-written stubs. |
| E2E | One full run of the built `lcc` binary (`cliEntry` from `test/helpers/buildCli.ts`) against a scripted temp repo, asserting exit code, stdout, stderr, the report file and the repository state. | The real CLI process, real git, throwaway repo and output folder per test. |
| Load | The numeric spec §6 NFRs: report size and progress cadence. | The load tool already in your repo, or e.g. k6 or Locust. Here both scenarios are single generation or run measurements (see NFR validation). |
| Component | One section of the rendered report (a table, the notices, the override notes, a chart block) checked in a DOM built from the rendered HTML string. | Render from a literal report model and parse it into a DOM. Assert text, structure and placement. No browser and no full app. |
| Visual-regression | <!-- N/A: the report's correctness is in its numbers and text, which unit, component and e2e-through-UI tests cover; Chart.js canvas baselines are font- and OS-dependent and would make the browser suite flaky (sad.md §11 «keep the browser suite small»). Cosmetic breakage is covered by the manual offline open before each release (spec §6). Owner decision 2026-12-05. --> N/A | — |
| E2E-through-UI | The generated report opened in a headless browser from a file, with the network off: the view switches clicked, the marks read, and injected content proved inert. | The built CLI generates the report from a fixture repo, and the browser opens that file. Kept small (sad.md §11). Every rule is already proven by unit tests (ADR-0006), so this level proves only wiring and inertness. |

## AC coverage

Every spec.md §5 AC maps to at least one row. «Fixture» means a temp repo built by `test/helpers/tempRepo.ts`. The e2e rows for error ACs each assert the cli.md §6 exit number and the single `lcc: …` stderr line, that no report is written, and that the repository is unchanged.

| AC (spec.md §5) | Test name (intent-based) | Level | Expected outcome |
|---|---|---|---|
| AC-01 happy path | a run on a complete clone writes one report and prints its path | e2e | Exit 0. One report file at the default location in the working folder (or the chosen `--output`), and its path printed. It contains the tables and both chart sections. |
| AC-01 happy path | the rendered report references no external address and carries the content security policy | unit | No `http(s)://`, protocol-relative, `src=` or `href=` reference leaves the file. The CSP is `default-src 'none'` with hashes that match the inline script and style. |
| AC-01 happy path | the report opens offline and shows tables and both charts | e2e-through-UI | With the network blocked, the page loads with zero outgoing requests, both tables are visible, and both chart canvases are drawn. |
| AC-01 happy path | a report with no counted line explains the empty state instead of drawing charts | e2e-through-UI | A fixture with only an image and build output: a note pointing at the ignore patterns replaces both charts and their switches, and the page loads no script and logs no error (ADR-0001; `test/browser/report.browser.test.ts`, review F-18). |
| AC-01 happy path | every browser test leaves the report inert, not only the first load | e2e-through-UI | After each test, before the next reload, there is no CSP violation, page or console error, outgoing request or dialog (`test/browser/report.browser.test.ts` `afterEach`, review G-10). |
| AC-02 happy path | an existing report is replaced atomically | integration | The target holds the new content, no temp file is left in the folder, and the adapter reports that it replaced a file. |
| AC-02 happy path | a re-run to the same output says the file was replaced | e2e | Exit 0. The output line says the existing report was replaced, and the file holds the new report. |
| AC-02 happy path | a new report is private to its owner and a replaced one keeps its mode | integration | A new report is created `0600` under any umask; a replaced report keeps its permission bits (`test/integration/report/output.test.ts`, review F-16). |
| AC-02b error | a failed write leaves the existing report byte-identical | integration | The write fails partway (for example, the target folder becomes read-only before the rename). The existing file is byte-identical and no temp file remains. |
| AC-02b error | a failing run keeps the existing report untouched | e2e | A pre-existing report at the output path. Runs that fail in preflight (bad pattern) and during analysis (a git failure is forced) both exit non-zero, and the file is byte-identical. |
| AC-02b error | a long, legal report name is written; a name past the limit, a full quota or a too-large file is «cannot write» | integration | A 240-byte name writes the report through the fixed-length `.lcc-<16 hex>.tmp` temp file; a 300-byte name ends in `PERMISSION_DENIED` naming the file, with no temp file left; EDQUOT and EFBIG map to «cannot write» (`test/integration/report/output.test.ts`, review G-08). |
| AC-02b error | no temporary folder is left behind on success or on failure | e2e | With a private `TMPDIR`, the folder is empty after a successful run, a run with `blame.ignoreRevsFile` configured, a failure mid-run and a failing ignore-revs pin (`test/integration/cli.run.test.ts`, `test/integration/git/ignoreRevs.test.ts`, review G-05). |
| AC-02c domain invariant | an output location inside the repository is refused in preflight | unit | With fake ports, an output path inside the work tree or the git directory stops the run before any history query, and no later check runs. |
| AC-02c domain invariant | running from inside the repository without `--output` is refused | e2e | Exit 10. The message names the path and the repository root and asks for `--output`. No report is written, in the repo or anywhere else: the default `<repo-name>-lcc.html` does not exist, the repository state matches a snapshot taken before, and the output folder is unchanged (review G-16). |
| AC-03 happy path | the current tables list every row largest first with count and share | unit | Both tables order rows by count descending, with ties by key ascending. Each share equals its count divided by the total. The header names the checked-out commit and its date. |
| AC-03 happy path | the author table shows each author by name and email | component | Every author row shows the name, the email, the count and the share. The section names the commit and date it describes. |
| AC-03b happy path | file types follow the last-dot, no-extension and lower-case rules | unit | `Makefile` and `.eslintrc` → «(no extension)». `x.d.ts` → `.ts`. `A.TS` and `b.ts` → one `.ts` type. |
| AC-04 domain invariant | the three totals are equal at the commit and at every sample point | unit | For valid input, file-type, author and overall totals are equal. A deliberately broken input raises the totals-mismatch error and produces no model. |
| AC-04 domain invariant | the report data keeps per-period sums equal to the totals | contract | In the embedded data from a fixture run, every view's series values sum to that period's total, and the totals match the tables (cli.md §9.3). |
| AC-04 domain invariant | a full run's report data has equal totals everywhere | e2e | In the report from a multi-author, multi-type fixture, file-type, author and overall totals are equal at the commit and at every sample point. |
| AC-04 domain invariant | a changed file whose name starts with a newline or a byte-order mark is re-blamed | e2e | The fidelity fixture holds `src/\nnl.ts` and `\ufeffbom.ts`, edited by a second author at a later point; the figures equal naive `git blame` at every sample point (`test/integration/fidelity/fidelity.test.ts`, review G-01). |
| AC-04 domain invariant | the touched list keeps names that start with a newline or a byte-order mark | integration | `touchedPaths` returns exactly `\nnl.ts`, `\ufeffbom.ts` and the plain name, with nothing stripped or added, also for a change-and-revert within one interval where the blob is unchanged; putting back a leading-newline strip or a BOM-stripping decoder fails it (`test/integration/git/history.test.ts`, review H-14). |
| AC-04 domain invariant | a path whose blob changed is re-blamed even if the touched list misses it | unit | With a fake port whose touched list is empty, a path whose blob differs from the previous point is blamed again (`test/unit/pipeline/run.test.ts`, review G-01). |
| AC-05 happy path | the default noise patterns cover every noise category | unit | Each category has a matching example path that is excluded: lock files, generated code, build output, vendored code, images and binaries by extension. Ordinary source paths are kept. |
| AC-05 happy path | files git judges binary are excluded even without a matching pattern | integration | In a fixture, a binary blob with a source-like extension is listed as binary. That judgement uses the commit's own committed attributes. |
| AC-05 happy path | a default run counts no noise and lists the patterns and binary count | e2e | A fixture with noise files next to source files. No noise path contributes lines to any table or view, and the report lists the default patterns and the number of binary files excluded. |
| AC-05 happy path | a file whose name is not valid UTF-8 is skipped and counted | integration | A Latin-1 name at HEAD is never blamed or counted, and the report shows «1 file skipped at one or more sample points: its name is not valid UTF-8»; two Latin-1 names that exist only in the past are counted as 2 distinct names (`test/integration/names/nonUtf8.test.ts`, `test/unit/pipeline/run.test.ts`, review F-12, H-05). |
| AC-05 happy path | binary judgement is per path, on its content at each sample point | e2e | A binary file that becomes text, and a symlink that becomes a binary file, are judged on what they are at each point (`test/integration/fidelity/fidelity.test.ts`, `test/integration/noise/noise.test.ts`, review F-01). |
| AC-06 happy path | the team lead's patterns are merged after the defaults with their source | unit | The merged list is defaults, then config file, then command line, each pattern carrying its source. A matching path is excluded. |
| AC-06 happy path | a pattern from the command line or the config excludes files and is listed | e2e | A snapshot-file pattern given by `--ignore` in one run and in the config file in another: the matching files are absent from every table and view, and the pattern is listed with its source. |
| AC-07 error | each invalid or re-including pattern is rejected with its rule | unit | Every cli.md §4.3 rule, including a leading `!`, yields the invalid-pattern error naming the pattern, its source and the broken rule. |
| AC-07 error | an invalid pattern stops the run before analysis | e2e | Exit 4, the message names the pattern and the reason, no report is written, and no git history query ran. |
| AC-08 happy path | one sample point per UTC month from the first commit to the checked-out commit | unit | The months run from the first commit's month to the checked-out commit's month (not the run month), with no duplicates. Out-of-order commit dates cannot reorder them. |
| AC-08 happy path | the first-parent timeline is read with commit dates | integration | A fixture with a merged side branch: only first-parent commits come back, with UTC committer dates, newest first. |
| AC-08 happy path | the line chart switches between monthly and yearly and between file type and author | e2e-through-UI | Clicking each switch redraws the line chart with the matching precomputed view: point count = months or years, series = file types or authors. No reload. |
| AC-09 domain invariant | a completed year's value is its December composition, not a sum | unit | For a year with 12 monthly points, the yearly value equals the December point. |
| AC-09b domain invariant | an unfinished last year takes the checked-out commit and is marked incomplete | unit | A history ending in May: the last year's value equals the checked-out commit's composition and carries the incomplete flag. No other year is flagged. |
| AC-09b domain invariant | the yearly chart shows the incomplete-year mark | e2e-through-UI | After switching to yearly, the last year's label or legend shows it is incomplete, and earlier years do not. |
| AC-10 happy path | a month without commits carries the previous composition | unit | A gap month exists and equals the composition of the last commit before it, so the timeline has no holes. |
| AC-11 happy path | more than ten series collapse into ten named series plus «others», chosen by D5 | unit | With 12 authors, the view names ten by cli.md D5: the authors present at the latest period by their value there, then the departed authors by their peak, ties by key; «others» holds the rest. With exactly 10 there is no «others», and with more than ten current authors no departed author takes a slot. The tables still list all 12 (`test/unit/analysis/views.test.ts`, review F-02). |
| AC-11 happy path | named series labels are distinct | unit | Two authors with the same name, and a real author named «Others», are labelled `Name <email>` (D5; `test/unit/analysis/views.test.ts`, `test/browser/report.browser.test.ts`, review F-17). |
| AC-11 happy path | no view exceeds eleven series | contract | Every view in the embedded data has at most 11 series, and «others» appears only when there are more than 10 keys (cli.md §9.3). |
| AC-11 happy path | the chart legend shows ten series plus «others» | e2e-through-UI | A fixture with 12 authors: the author view's legend has 11 entries, the last one «others». Each line-chart legend entry is a line sample carrying its series' dash, so no two series differ by colour alone (review F-22, G-09). |
| AC-12 happy path | each stacked column sums to the total at its period | unit | For every period in every view, the sum of the series equals that period's total. |
| AC-12 happy path | the stacked-column view data matches the line chart's views | contract | Both charts read the same four precomputed views, and the stacked total per period equals the period total in the data block. |
| AC-12 happy path | the stacked-column chart switches like the line chart | e2e-through-UI | Clicking the granularity and dimension switches redraws the stacked chart with the matching view, with stacking on. |
| AC-13 cross-context | the repository's mailmap merges two addresses into one author | unit | Two raw emails with the same mailmap email resolve to one author key, carrying the lines of both. |
| AC-13 cross-context | the identity pass applies the checked-out commit's mailmap, not the working folder's | integration | A fixture with a committed `.mailmap` and a different, uncommitted `.mailmap` edit: identities follow the committed one. |
| AC-13 cross-context | a run with a repository mailmap shows one author row | e2e | One author row and one series, with both addresses' lines, on a run with no `-c` at all (review G-14). |
| AC-14 cross-context | the alias list merges two addresses under the alias name | unit | Two addresses listed in one alias entry resolve to one author shown under the alias list's name. |
| AC-14 cross-context | an alias-list run merges the author and leaves the repository unchanged | e2e | One author row and series under the alias list's name, which no commit uses, asserted in the author-table row and the series label; the repository state is identical before and after (review G-13). |
| AC-15 error | an address in two alias entries is a conflict | unit | The alias-conflict error names the address and both people with their entry indexes. |
| AC-15 error | an alias conflict stops the run before analysis | e2e | Exit 5, the message names the address and both people with their entry indexes, no report is written, and no git history query ran (review G-15). |
| AC-15b cross-context | the alias list wins over the mailmap and the override is recorded | unit | The address resolves to the alias list's person, and the model records one override (address, mailmap person, alias person). |
| AC-15b cross-context | an override is recorded only when the alias list and the mailmap name different people | unit | No override when the mailmap maps the address to the same person, or to another address of the same alias entry (`test/unit/analysis/identity.test.ts`, review F-03). |
| AC-15b cross-context | the report notes each alias override | component | The override notes section lists the address and both people. It is absent when there are no overrides. |
| AC-15b cross-context | an overriding alias list moves the lines and the report notes it | e2e | The address's lines count for the alias list's person, and the report carries the override note. |
| AC-16 happy path | the composition framing sits next to every author table and chart, and the internal-use notice is on the first screen | component | The framing text (last-changer attribution, composition, not productivity) is adjacent to the author table and to each chart's author view. The personal-data, internal-use notice is in the header, before any table. |
| AC-16b happy path | repository-derived text is escaped in HTML and in the embedded JSON | unit | Paths, names and messages containing `<script>`, `</script>`, `&`, quotes, U+2028 and U+2029 come out as inert text. The JSON block cannot close its script element and round-trips to the original strings. |
| AC-16b happy path | injected markup renders literally and never runs | e2e-through-UI | The report from an injection fixture (hostile path, author name and commit message): the text is visible exactly as written, no injected element exists, no injected script ran (a canary flag stays unset), and no CSP violation came from report content. |
| AC-17 error | a non-clone, a bare repository and an empty repository are detected | integration | The repository probes classify each fixture with its specific reason. A HEAD whose commit object is missing gives «git could not read it: …», never «no commits», and a `.git` file pointing at a regular file gives NOT_A_CLONE, not PERMISSION_DENIED (`test/integration/git/repo.test.ts`, review H-06, H-08). |
| AC-17 error | a non-analysable folder stops the run | e2e | Exit 8 for each case (missing folder, plain folder, bare repo, repo with no commits), the message carries the matching reason, and no report is written. |
| AC-17 error | dubious ownership and an unexpected git refusal give their own reasons | unit | git's «dubious ownership» refusal is explained (personal `safe.directory` does not apply; run as the owner), and any other probe failure reads `git could not read it: <git stderr line>` (`test/unit/git/probeFailure.test.ts`, review F-11). |
| AC-17b happy path | a subfolder and a linked worktree resolve to the repository root | integration | Both probes return the repository's top-level root and the checked-out commit of that working copy. |
| AC-17b happy path | running on a subfolder analyses the whole repository and names the root | e2e | The report covers files outside the subfolder and states the analysed root. |
| AC-18 domain invariant | shallow and partial clones are detected | integration | A shallow clone and a partial clone made from a local fixture with `file://` (no network) are flagged as incomplete, with their kind. |
| AC-18 domain invariant | an incomplete clone stops the run with how to complete it | e2e | Exit 9, the message names shallow or partial and the matching completion hint, no report is written, and nothing was fetched. |
| AC-19 authorization | an unreadable clone and an unwritable output folder are refused | integration | With permissions removed on a temp folder, the probe returns permission denied naming the path. Skipped with a stated reason when running as root. |
| AC-19 authorization | a permission refusal stops the run with no partial report | e2e | Exit 11, the message names the location and whether reading or writing failed, and no file or temp file is left. Skipped with a stated reason when running as root. |
| AC-19 authorization | an OS temp directory that cannot be used stops the run | e2e | With `TMPDIR` pointing at a missing folder, and at a folder without write permission, the built CLI prints one `lcc: cannot write "<tmpdir>": <reason>` line, exits 11 and writes no report (`test/integration/cli.run.test.ts`, cli.md §6 row 11, review H-07). The unwritable case is skipped as root. |
| AC-19 authorization | an unreadable repository part is named | integration | A clone folder that can be listed but not entered, and an unreadable `.git`, `HEAD`, `objects/` or `refs/` (the main repository's, from a linked working copy) each give `PERMISSION_DENIED` naming that location, also on the built CLI (`test/integration/git/repo.test.ts`, `test/integration/safety/safety.test.ts`, review F-11, G-04, G-07). Skipped as root. |
| AC-20 error | a missing git binary is detected | integration | The runner, given a `PATH` without git, reports git missing instead of an unexpected error. So does a `git` that cannot be started: not executable, a `PATH` entry that is a file, a symlink loop (review F-04, G-03). A working folder that cannot be entered or is gone is named instead (review G-04) (`test/integration/git/run.test.ts`). |
| AC-20 error | a missing git stops the run at once | e2e | Exit 6 with the install-and-reach message, no report is written, and no other check ran. |
| AC-21 domain invariant | the repository is unchanged after success and after every failure path | e2e | A fixture with uncommitted changes, an untracked file, a dirty `.mailmap` and a dirty `.gitattributes`. After the successful run and after each failing run, refs, HEAD, index, working-folder files, `git status` output and `.git/config` match a snapshot taken before. The report reflects committed history only. |
| AC-21 domain invariant | blame's ignore-revs list comes from committed history only | integration | Every non-empty configured `blame.ignoreRevsFile` value counts and an empty value is a no-op, as in `git blame`; a leading `:(optional)` is stripped and a name that looks like pathspec magic is read literally; each is read from its copy at HEAD (an uncommitted edit or deletion changes nothing), and a committed symlink is followed inside HEAD, also in a folder part of the path (`test/integration/git/ignoreRevs.test.ts`, review F-10, G-02, H-01, H-02, H-04). |
| AC-21 domain invariant | no attribute file outside committed history changes the figures | integration | Personal and system attribute files, `.git/info/attributes` and a repository-local `core.attributesFile` leave the binary judgement and the report byte-identical (`test/integration/git/binary.test.ts`, `test/integration/fidelity/fidelity.test.ts`, review F-09, G-06). |
| AC-22 error | a missing, unreadable, non-JSON or wrongly shaped config file is rejected | unit | Each cli.md §4.1 rule yields the invalid-configuration error with the file path and the exact problem (not found, cannot be read, not valid JSON, field path, unknown key). |
| AC-22 error | a bad config file stops the run before analysis | e2e | Exit 3, the message names the file and the problem, no report is written, and no git history query ran. |
| (cli.md §6) | every error code maps to its fixed exit number | contract | Every `ErrorCode` maps to the exit number in cli.md §6, no two codes share a number except the documented exit 1 pair, and the CLI never calls `process.exit`. |

## Edge cases / error paths

Every error and authorization AC (AC-02b, AC-07, AC-15, AC-17, AC-19, AC-20, AC-22, plus the AC-02c and AC-18 refusals) already has its own dedicated rows above. The rows below cover the boundary and failure cases that the spec, the SAD and the ADRs imply.

- Incremental re-blame on a fixture with merges (with and without net change), a rename, a delete-and-re-add, a revert and side-branch edits (integration, on the built CLI) → expected: per-file line counts at every sample point equal a naive full `git blame` of that file at that commit (ADR-0002; sad.md §10 QG-1, §11).
- A hostile personal git configuration (whitespace-ignoring and move/copy detection turned on, a global mailmap, a global attributes file, autocrlf) (e2e) → expected: figures identical to a run without it, because only the analysed repository's own settings apply (spec §6 attribution accuracy).
- The repository's own `blame.ignoreRevsFile` setting (e2e) → expected: honoured, because the lines of the ignored revision are attributed past it (spec §1, §3).
- A fixture with a submodule, a symlink and an LFS pointer file next to regular files (integration) → expected: none of the three is counted. Blank lines and an empty file are counted as surviving lines (0 lines for the empty file).
- A commit dated 23:30 at −05:00 on 31 January (unit) → expected: its sample point is February, because months are UTC.
- A repository with a single commit (e2e) → expected: one sample point, one monthly value, and a yearly value marked incomplete. The report is still written.
- Paths with non-ASCII characters and spaces (integration) → expected: counted and shown under their real path, never in git's quoted escape form.
- A git failure during the analysis, forced on one path (e2e) → expected: exit 12 naming the subcommand, the sample month, the short commit and the path. No report is written, the temp file and temp folder are removed, and the repository is unchanged.
- A totals mismatch injected into the pipeline before rendering (unit, fake ports) → expected: the internal totals-mismatch error naming the period and the three totals, and the output port is never called.
- git below the supported minimum version (integration, with a fake git on `PATH` that reports an old version) → expected: exit 7 naming the found and the required version, before any repository check.
- Unknown option, missing `<repo>`, extra positional or bad `--jobs` (e2e) → expected: exit 2 with the reason and the usage line.
- An unexpected internal error (unit, on `run()`) → expected: exit 1 with one `lcc: internal error: …` line. The stack is printed only with `--verbose`.
- Two runs on the same unchanged clone (e2e) → expected: byte-identical reports. No run timestamp, locale-dependent number or ordering instability gets in (sad.md §8 Determinism).

## Test data

- Seed strategy: named fixture builders on top of `test/helpers/tempRepo.ts`. Each one scripts commits with fixed `GIT_AUTHOR_DATE` / `GIT_COMMITTER_DATE` and identities that use only `Test User`-style names and `*@example.test` addresses. The named fixtures are:
  - **multi-author, multi-type**: several authors and file types, extension-case and no-extension files (AC-03, AC-03b, AC-04);
  - **noise**: lock files, generated, build, vendored, image and binary files next to source (AC-05, AC-06);
  - **multi-year history**: three or more years, gap months, and an unfinished last year (AC-08 – AC-12);
  - **12 authors** (AC-11);
  - **aliases**: a committed `.mailmap`, an alias-list config, and an override case (AC-13 – AC-15b);
  - **injection**: markup and script in paths, author names and commit messages (AC-16b);
  - **equivalence**: merges, a rename, a delete-and-re-add, a revert and side-branch edits (edge cases);
  - **dirty working folder**: uncommitted edits, an untracked file, a dirty `.mailmap` and a dirty `.gitattributes` (AC-21);
  - **repository shapes**: bare, empty, shallow and partial clones made locally with `file://`, a linked worktree, and a subfolder (AC-17 – AC-18).

  Unit, contract and component tests use plain report-model and entity literals shaped like `data-model.md`. The size scenario builds a synthetic model, not a repository.
- Integration dependency: a real git repository built per test, plus a real temp output folder. git is never mocked. Fake ports appear only in `pipeline` unit tests, where they replace the adapters by design (ADR-0005).
- Cleanup boundary: **per test** for integration and e2e. Every test gets its own temp repo and output folder, removed after the test, so tests can run in any order and in parallel. **Per suite** for e2e-through-UI: the reports are generated once at suite start and removed at suite end. The built CLI is built once per test run by the existing global setup. Permission tests restore permissions before removal.

## NFR validation (load)

The load tool is the one already in your repo, or e.g. k6 or Locust. Neither numeric NFR here is about throughput, so each scenario is one measured generation or run.

- NFR «report size ≤ 5 MB for 72 monthly sample points × 100 authors × 50 file types» → scenario: rate = one report generation from a synthetic model of that shape (full tables plus four views), duration = a single generation. Assert the written file's size in bytes is ≤ 5,242,880.
- NFR «a progress line updated at least every 10 s during a run longer than 10 s» → scenario: rate = one run of the built CLI against a fixture slowed so that the run lasts about 25 s, duration = the whole run. Assert the longest gap between consecutive progress lines on stderr, measured from the 10 s mark to the end, is ≤ 10 s. Implemented as `test/integration/progress/cadence.test.ts`: a `git` shim on `PATH` sleeps before delegating to the real git, sized from a first counting run; opt-in with `LCC_CADENCE=1` (review G-19). The pipeline's fake-clock unit test separately pins the 5 s target cadence (sad.md §8).
- NFR «runtime on the target repository» → <!-- N/A: target is TBD (spec §6, §8 open question); closed by the timed recon run before roadmap step 6, not by an automated test -->

The other numeric NFRs are verified by the coverage rows above: offline 0 external resources (AC-01 unit and e2e-through-UI rows), 0 changes to the analysed repository (AC-21), 100% attribution match (the equivalence and hostile-configuration edge cases), and equal totals in 100% of reports (AC-04).

## CI placement

Advice only. `implement` and `.github/workflows/ci.yml` own the actual wiring.

- On every PR: unit, contract, component, integration, e2e, the report-size load scenario, and the e2e-through-UI suite. The browser suite is about 6 tests. CI must provision a headless browser for it, which adds roughly 30–60 s of setup (owner decision 2026-12-05).
- On schedule / pre-release: the ~25 s progress-cadence load scenario (`.github/workflows/cadence.yml`, weekly and on manual trigger), and the manual offline open of a real report with the network disabled (spec §6).
