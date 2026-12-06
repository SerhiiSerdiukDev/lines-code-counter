---
status: Draft
owner: "Serhii Serdiuk"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-05"
feature_size: "L"
---

# Spec — lines-code-counter

> **Glossary:** [CONTEXT](../../../CONTEXT.md) (repo root; no feature-level glossary)
> **Reference module / docs / channels used:** [`docs/idea-brief.md`](../../idea-brief.md) (reused, outcome ready-for-specify), [`docs/roadmap.md`](../../roadmap.md) steps 2–5 and open decisions D1–D3, [`docs/architecture-map.md`](../../architecture-map.md) constraints, plus owner answers given in this specify session.

## 1. Context

A team lead looking after a large, long-lived SaaS UI codebase (5–6 years of history, exact size not yet measured) has no easy way to see what that codebase is made of. They want to know how many surviving lines exist per file type, whose authored lines make up the code that is still alive, and how that composition changed month by month and year by year (idea brief §2, §3). The developers named in such a report are affected by it but are not its users.

There is no external trigger or deadline. The motivation is the owner's wish to have a tool of their own that they can adapt to their needs (idea brief §4). An existing open-source approach (blame-over-time by author and extension) was considered and rejected for reuse because it produces image plots rather than one report with tables, and the owner wants their own tool (idea brief §7).

Committed approach (owner-accepted, idea brief §7): a locally run command-line tool takes a local clone of a GitHub repository and writes one self-contained HTML report. Each surviving line is attributed to the author who last changed it. The report holds tables of the current composition by file type and by author, and two over-time charts, a line chart and a stacked-column chart, each switchable between monthly and yearly granularity and between file type and author. History is sampled once per month along the first-parent line of the analysed history. Noise files are excluded by default, the team lead can add their own ignore patterns, and one person's several names and emails are merged into one author.

Traceability and decisions taken in this session:
- Scope: the whole first version, roadmap steps 2–5. Roadmap step 6 (scale to the target repository) stays an open question in §8, because the target repository has not been measured (idea brief §6 risk 1, §8).
- File type = the lower-cased file extension, with no language mapping (roadmap D1, owner decision 2026-12-05).
- The over-time charts switch between file type and author (roadmap D2, owner decision 2026-12-05).
- Author aliases = the analysed repository's own mailmap plus an optional alias list in the tool's configuration (roadmap D3, owner decision 2026-12-05).
- When the team lead's alias list and the analysed repository's mailmap disagree about one address, the alias list wins and the report notes the override, because the team lead cannot change the analysed repository (owner decision 2026-12-05, critic review).
- Which lever to use if the full-history run proves too slow (sparser sampling, reuse of earlier results, a limited history window) belongs to roadmap step 6, not to this spec; every option would change AC-08, AC-10 and the glossary's monthly sampling, so step 6 changes them deliberately (owner decision 2026-12-05, critic review).
- Input = a local clone only. The tool never clones or fetches, so it needs no network and no credentials of its own (owner decision 2026-12-05, consistent with idea brief §5 «operator's own local git access»).
- Analysed history = the commit the clone currently has checked out, followed back along its first parent; a month belongs to a commit by its commit date in UTC (roadmap «Decisions so far»; easy-depth assumption, owner-accepted in the assumptions ledger 2026-12-05).
- Bulk-change commits are not filtered by the tool in this version. A repository's own setting for ignoring revisions in blame still applies because the version-control tool honours it (roadmap «Out of scope»).
- Attribution mode = the version-control tool's plain last-changer attribution: a line changed only in whitespace, or moved or copied from elsewhere, counts for whoever made that change. Only the analysed repository's own settings take part; the team lead's personal or machine-wide version-control settings never change the figures, so the same clone gives the same report on any machine (owner decision 2026-12-05, clarify).
- Ignore patterns use the same syntax as the version-control tool's ignore files, matched against each file's path relative to the repository root, case-sensitively; re-including a file with a leading «!» is not supported, so the default noise exclusions cannot be silently undone (owner decision 2026-12-05, clarify).
- The team lead's own ignore patterns and alias list live in one configuration file whose path the team lead passes on the command line; extra ignore patterns can also be given directly on the command line. The tool never looks for a configuration file on its own, not in the analysed repository and not in the team lead's home folder (owner decision 2026-12-05, clarify; file format is a design decision).
- Clarify assumptions (easy depth, owner-accepted in the assumptions ledger 2026-12-05):
  - Sample point rule: walking back from the checked-out commit along its first parent, a month's sample point is the first commit met whose commit date is on or before that month's end, so out-of-order commit dates cannot reorder the timeline. The checked-out commit is the latest sample point, and the timeline ends in its month, not in the month of the run.
  - Counted entries: regular tracked files only. Submodule entries, symbolic links and large-file-storage pointer files are not counted. Blank lines in counted files are surviving lines like any other.
  - Noise detection = the default ignore patterns plus any file the version-control tool itself treats as binary; the repository's attribute files and «generated» header comments are not read.
  - Author identity = the lower-cased email address after the repository's mailmap and the team lead's alias list are applied; the same name used with different addresses stays separate unless an alias says otherwise. The shown name is the one the alias list or mailmap gives, otherwise the name on that address's most recent commit. Alias list entries name people by email address.
  - File type = the part of the file name after its last dot, lower-cased (`x.d.ts` → `.ts`); a name whose only dot is its first character (`.eslintrc`) has «(no extension)».

## 2. Goals

- The team lead can see, from one offline file, how the living codebase divides by file type and by author right now.
- The team lead can see how that composition grew, shrank and shifted over the repository's history, by month and by year, as both a line chart and a stacked-column chart.
- The numbers are trustworthy enough to discuss with the team: noise files do not inflate them, one person is not split across several rows, and the figures add up the same way whichever way they are sliced.
- The report reads as a description of the codebase, not as a ranking of people.

## 3. Non-goals

- **A hosted web service or dashboard.** The tool runs locally and writes a static file; there is no server, hosting or sign-in (idea brief §5).
- **Publishing through a CI job or a static-site host.** Not part of this idea; it may be revisited later (idea brief §5).
- **Evaluating or ranking developers' performance.** Per-author numbers describe codebase composition only (idea brief §5).
- **Churn metrics (lines added or removed per commit).** The attribution model is last-changer of each surviving line, not activity (idea brief §5).
- **Cloning or fetching from a remote address.** The team lead supplies a local clone they already have access to, which keeps the tool free of credentials and network access (owner decision 2026-12-05).
- **Filtering out bulk-change commits (mass reformatting, codemods).** Dropped from the first version by the owner (roadmap «Out of scope»).

## 4. User stories

### US-01: Generate the composition report

**As a** team lead
**I want** to run one command against a local clone and get one report file
**So that** I can open it in a browser, offline, and see what the codebase is made of

### US-02: See current composition tables

**As a** team lead
**I want** tables of surviving lines at the checked-out commit, by file type and by author, with counts and shares
**So that** I can see which kinds of code dominate and whose authored lines make up the living code

### US-03: Keep noise out of the numbers

**As a** team lead
**I want** lock files, generated code, build output, vendored code, binaries and images excluded by default, and to add my own ignore patterns
**So that** the figures reflect the code the team actually maintains

### US-04: See composition over time as lines

**As a** team lead
**I want** a line chart of surviving lines over the repository's history, switchable between monthly and yearly and between file type and author
**So that** I can see which kinds of code and whose code are growing or shrinking

### US-05: See composition over time as stacked columns

**As a** team lead
**I want** the same history as a stacked-column chart with the same switches
**So that** I can see how the parts add up to the whole at each point in time

### US-06: Merge one person's aliases

**As a** team lead
**I want** one person's several names and email addresses counted as one author
**So that** one person's code is not split across several rows

### US-07: Read the numbers as composition, not as a ranking

**As a** team lead
**I want** the report to explain what an author's line count means and does not mean
**So that** whoever reads it does not mistake it for a measure of people's productivity

### US-08: Get a clear stop when the input can't be analysed

**As a** team lead
**I want** the tool to stop with a plain explanation when the path, the clone, my options or my environment are not usable
**So that** I can fix the cause instead of getting a wrong or partial report

## 5. Acceptance criteria

### AC-01 (US-01) — happy path

**Given** a team lead has a complete local clone of a repository with history
**When** the team lead runs the tool against that clone
**Then** the tool writes one report file (in the folder the tool was run from, unless the team lead chose another location), tells the team lead where it was written, and the report opens in a browser with no network connection and shows the composition tables and both over-time charts

### AC-02 (US-01) — happy path

**Given** a report file already exists at the output location the team lead chose
**When** the team lead runs the tool again with the same output location
**Then** the tool replaces that file with the new report and says it did so

### AC-02b (US-01) — error

**Given** a report file already exists at the chosen output location
**When** a run of the tool fails for any reason
**Then** the existing file at that location is left exactly as it was

### AC-02c (US-01) — domain invariant

**Given** a team lead who chooses an output location inside the analysed repository, or runs the tool from inside it without choosing one
**When** the team lead runs the tool
**Then** the tool stops before analysing, explains that it never writes into the analysed repository and asks for an output location outside it, and writes no report

### AC-03 (US-02) — happy path

**Given** a clone whose checked-out commit has counted files of several file types written by several authors
**When** the team lead opens the report
**Then** the report shows one table of surviving lines per file type and one per author at that commit, each row with its line count and share of the total, ordered from largest to smallest, each author shown by name and email address, and states which commit and date the tables describe

### AC-03b (US-02) — happy path

**Given** a clone with tracked files that have no extension, such as build scripts named without one
**When** the team lead opens the file-type table
**Then** those files, and files whose only dot is the first character of their name (such as `.eslintrc`), are counted together under one «(no extension)» file type; a name with several dots takes the part after its last dot (`x.d.ts` counts as `.ts`); and files whose extensions differ only in letter case are counted under one lower-cased file type

### AC-04 (US-02) — domain invariant

**Given** any report the tool produced
**When** the team lead compares the totals of the file-type table, the author table and the overall count, at the checked-out commit or at any sample point in the charts
**Then** all three totals are the same number, because every surviving line belongs to exactly one author and exactly one file type

### AC-05 (US-03) — happy path

**Given** a clone containing lock files, generated code, build output, vendored code, binary files and images alongside source files
**When** the team lead runs the tool without any ignore options
**Then** none of those noise files contribute lines to any table or chart, files the version-control tool treats as binary are excluded even when no pattern matches them, and the report lists the ignore patterns that were in effect and how many files were excluded as binary. A file whose name is not valid UTF-8 is skipped: it contributes no lines anywhere, and the report says how many distinct files were skipped this way at any sample point, not only at the checked-out commit (review 2026-12-05, F-12; review 2026-12-06-2, H-05)

### AC-06 (US-03) — happy path

**Given** a team lead who adds their own ignore pattern, for example for snapshot files, on the command line or in their configuration file
**When** the tool runs
**Then** files matching that pattern are excluded from every table and chart in addition to the default noise files, and the report lists the team lead's pattern among those in effect

### AC-07 (US-03) — error

**Given** a team lead who supplies an ignore pattern that is not valid in the version-control tool's ignore-file syntax, or that starts with «!» to re-include files
**When** the team lead runs the tool
**Then** the tool stops before analysing anything, names the pattern it could not accept and why, and writes no report

### AC-08 (US-04) — happy path

**Given** a clone whose analysed history spans several calendar years
**When** the team lead opens the line chart in the report
**Then** the chart shows one point per month from the month of the first commit to the month of the checked-out commit (not the month of the run), the team lead can switch it to one point per year, and can switch its series between file types and authors without regenerating the report

### AC-09 (US-04) — domain invariant

**Given** a history containing a completed calendar year with twelve monthly sample points
**When** the team lead switches the line chart to yearly granularity
**Then** that year's value equals the composition at its December sample point, not the sum of its monthly values

### AC-09b (US-04) — domain invariant

**Given** a history whose last calendar year ends before December, because the checked-out commit falls earlier in that year
**When** the team lead switches the line chart to yearly granularity
**Then** that year's value equals the composition at its latest sample point (the checked-out commit), and the chart marks that year as incomplete

### AC-10 (US-04) — happy path

**Given** a calendar month in which no commit was made on the analysed history
**When** the team lead views the monthly chart
**Then** that month still appears and carries the same composition as the last commit before it, so the timeline has no gaps

### AC-11 (US-04) — happy path

**Given** more than ten authors (or file types) at the latest sample point
**When** the team lead views a chart by author (or by file type)
**Then** the chart shows ten separate series at most: first those present at the latest sample point, largest there first; then, in any slots still free, those gone by the latest sample point, largest by their peak first (ties by key). The rest are grouped into one «others» series, which appears only when something is left over. The tables still list every author and file type individually. Two series never share a legend label: authors who share a name, or an author named «Others», are shown as «Name <email>» (review 2026-12-05, F-02 owner decision, F-17)

### AC-12 (US-05) — happy path

**Given** the same clone as in AC-08
**When** the team lead opens the stacked-column chart
**Then** each column stacks the file types (or authors) of one month or one year, the column height equals the total surviving lines at that point, and the same monthly/yearly and file type/author switches work as on the line chart

### AC-13 (US-06) — cross-context

**Given** an analysed repository whose own mailmap says two email addresses belong to one person
**When** the team lead runs the tool
**Then** that person appears as one author row and one chart series carrying the lines of both addresses, without the team lead configuring anything

### AC-14 (US-06) — cross-context

**Given** a team lead whose alias list in their configuration file says that two email addresses belong to one person, and the analysed repository has no mailmap entry for them
**When** the team lead runs the tool
**Then** that person appears as one author in every table and chart, under the name the alias list gives, and the analysed repository is left unchanged

### AC-15 (US-06) — error

**Given** an alias list that maps the same email address to two different people
**When** the team lead runs the tool
**Then** the tool stops before analysing anything, names the conflicting address and both people it was mapped to, and writes no report

### AC-15b (US-06) — cross-context

**Given** an analysed repository whose own mailmap assigns an email address to one person, and the team lead's alias list assigns the same address to a different person
**When** the team lead runs the tool
**Then** the alias list wins: the address's lines are counted for the person the alias list names, and the report notes that the alias list overrode the repository's own mapping for that address

### AC-16 (US-07) — happy path

**Given** any report the tool produced
**When** the team lead or anyone they share it with reads the author table and the author charts
**Then** the report states next to them that a line is counted for whoever last changed it, that the figures describe the codebase's composition, and that they are not a measure of anyone's productivity or contribution; and the report's first screen states that it contains contributors' names and email addresses and is meant for internal use

### AC-16b (US-07) — happy path

**Given** an analysed repository whose file paths, author names or commit text contain markup or script
**When** the team lead opens the report
**Then** that content is shown as plain text exactly as written and nothing from the analysed repository runs in the browser

### AC-17 (US-08) — error

**Given** a team lead who points the tool at a folder that is not a repository clone, at a clone with no commits, or at a repository with no checked-out files (a bare repository)
**When** the team lead runs the tool
**Then** the tool stops, says that the folder is not an analysable clone and why, and writes no report

### AC-17b (US-01) — happy path

**Given** a team lead who points the tool at a subfolder of a clone, or at a linked working copy of a clone
**When** the team lead runs the tool
**Then** the tool analyses the whole repository that folder belongs to, and the report states which repository root it analysed

### AC-18 (US-08) — domain invariant

**Given** a clone whose history has been cut short (a shallow clone), or whose file contents were only partly downloaded (a partial clone), so that analysing it would need the network
**When** the team lead runs the tool
**Then** the tool stops before analysing, explains that the analysis needs the complete history and file contents locally and how to complete the clone, and writes no report, rather than producing charts that silently start late

### AC-19 (US-08) — authorization

**Given** a team lead who cannot read the clone, or cannot write to the chosen output location, with their own permissions on this machine
**When** the team lead runs the tool
**Then** the tool stops, names the location it was not allowed to read or write, and writes no partial report; it never asks for, stores or uses any other credentials than the team lead's own

### AC-20 (US-08) — error

**Given** a machine on which the version-control tool the analysis relies on is not installed or not reachable
**When** the team lead runs the tool
**Then** the tool stops at once and tells the team lead that this tool must be installed and reachable, and writes no report

### AC-21 (US-01) — domain invariant

**Given** an analysed repository with a known state before the run, including uncommitted changes in its working folder
**When** the tool finishes, successfully or not
**Then** the analysed repository's branches, checked-out files, uncommitted changes and configuration are exactly as before, and the report describes committed history only

### AC-22 (US-08) — error

**Given** a team lead who passes a configuration file that does not exist, cannot be read, or cannot be understood
**When** the team lead runs the tool
**Then** the tool stops before analysing anything, names the file and what is wrong with it, and writes no report

## 6. Non-functional requirements

| Aspect | Target | Measurement |
|---|---|---|
| Offline report | 0 resources loaded from outside the report file when it is opened | automated check that the written report references no external address; manual open with network disabled before each release |
| Read-only to the analysed repository | 0 changes to the analysed repository's refs, working folder and configuration per run | integration test compares the repository state before and after a run, on success and on each failure path |
| Attribution accuracy | 100% match: per-file line counts at a commit equal the version-control tool's plain last-changer attribution for that file and commit (no whitespace-ignoring, no moved/copied-line detection, the analysed repository's own settings only) | integration test on a scripted fixture repository with known authors and dates, run once with and once without a hostile personal version-control configuration; both runs give identical figures |
| Consistency of totals | file-type total = author total = overall total at the checked-out commit and at every sample point, 100% of reports | unit test on the aggregation, plus a check inside the report generation that fails the run on a mismatch |
| Report size | ≤ 5 MB for 72 monthly sample points × 100 authors × 50 file types | generation test on synthetic aggregates of that size |
| Progress feedback | a progress line updated at least every 10 s during a run longer than 10 s | manual run on a large repository; integration test with a slowed fixture |
| Runtime on the target repository | TBD, see §8 | timed run on the target repository during the recon pass in §8 |

## 6.1 Security / privacy

- **Data classification:** internal. The report reveals the analysed repository's structure and the names and email addresses of its contributors, which belong inside the team.
- **Personal data touched:** contributor display names and email addresses, read from the analysed repository's history and the team lead's alias list, and written into the report. No new data is collected and nothing leaves the machine.
- **AuthZ/AuthN impact:** none added. The tool acts only with the team lead's own file permissions and the version-control tool's existing access to the local clone; it holds no credentials and has no sign-in.
- **Abuse cases:**
  - Markup or script injected through file paths, author names or commit text in the analysed repository: everything taken from the repository is shown as plain text in the report and never runs.
  - Report passed outside the team: the report states on its first screen that it contains contributor names and email addresses and is meant for internal use.
  - Report used to rank or judge developers: the composition framing in AC-16 appears next to every per-author table and chart.
  - A hostile repository trying to make the tool run its content: the tool only reads history and file contents; it never runs hooks, scripts or other content from the analysed repository.
- **Security review:** Required: the report displays personal data and renders untrusted repository content. Scope is a light review of output escaping and of the personal-data notice during `review`.

## 7. Metrics / KPIs

- **Full-history report on the target repository** — baseline: 0 reports, target: 1 complete report of the team's main repository within 30 days of the first version being usable.
- **Duplicate author rows on the target repository** — baseline: TBD, counted from the first report as rows the team lead recognises as the same person; target: 0 known duplicates after one round of alias-list edits.
- **Noise in the top file types** — baseline: TBD, counted from the first report as noise types among the ten largest file types; target: 0 after the default exclusions plus at most one round of the team lead's own ignore patterns.
- **Repeat use** — baseline: 0, target: the team lead regenerates the report at least once a month for 3 consecutive months after the first version.

## 8. Open questions

- [ ] How large is the target repository (first-parent commits, tracked files, lines), and what full-history runtime is acceptable? Default now: no runtime target; monthly sampling as specified. — owner: Serhii Serdiuk, due: before roadmap step 6 starts; recon numbers wanted before `/sdd:tasks lines-code-counter` (recon pass from roadmap step 6). Re-dated 2026-12-05 by owner decision during `design`, which proceeded on the default (no runtime target, monthly sampling); tracked in sad.md §11
- [ ] Review finding F-14 (review-2026-12-05): `src/git/pool.ts` `createPool` is exported and tested but never used; the pipeline runs its own `mapLimit`. Keep one limiter. Either delete the pool and its tests, or replace `mapLimit` with it. — owner: Serhii Serdiuk, due: before the next roadmap step that changes `src/git/` or the blame concurrency, and no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-05.md`
- [ ] Review finding I-01 (review-2026-12-06-3, AC-05): a `diff.<driver>.binary` key set with no value (git reads it as true) is dropped from the binary check's shadow config (`src/git/binary.ts:42-45`), so files that `git diff` marks binary are counted. Copy a key that has no value as `true` and test it. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-02 (review-2026-12-06-3, AC-17): a corrupt HEAD object stops the run with exit 12 during the pre-run checks, and a branch ref with broken content is reported as "the repository has no commits" (`src/git/repo.ts:158-166`). Map both to `not an analysable clone: git could not read it: …`, and say "no commits" only for a truly missing branch ref. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-03 (review-2026-12-06-3, AC-01): with a repository-local `log.showSignature=true` and a signed HEAD, `git log -1 --format=%cI` (`src/git/repo.ts:179`) prints the signature check, and the run ends with an internal error (exit 1). Add `--no-show-signature` and test it. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-04 (review-2026-12-06-3, AC-22): a JSON syntax error in the config file can print a multi-line, unescaped stderr message, because Node's `JSON.parse` message quotes the file (`src/config/configFile.ts:40-42`). Reduce it to a position or escape it, and test a multi-line input. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-05 (review-2026-12-06-3, AC-05/AC-21): `contracts/cli.md` §8 still says only committed `.gitattributes` decide what is binary, against the H-03 owner decision (the local `core.bigFileThreshold` and `diff.<driver>.binary` also apply, as sad.md §8 says). Reword cli.md and add a test-plan row for the local-keys test. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-06 (review-2026-12-06-3, AC-16): the internal-use notice and the composition framing are proved only by renderer unit tests. Add a browser test on a generated report, a test-plan row and the task claim. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-07 (review-2026-12-06-3, AC-03/AC-03b): no generated report is checked for the file-type table's order, shares and commit/date line, or for the file-type classification rules. Assert them on a browser or built-CLI fixture. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-08 (review-2026-12-06-3, AC-13/AC-05/AC-04): test-plan rows 52, 61, 83 and 126 claim more than their tests prove (no line count in the run without `-c`; no subcommand or path asserted for a blame failure; a wrong citation; no totals-vs-tables check). Add the tests or correct the rows. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-09 (review-2026-12-06-3, AC-19): test-plan.md:104 labels the temp-folder stop (exit 11) as AC-19, but its task T50 claims no AC. Relabel the row `(cli.md §6 row 11)`, or add AC-19 to T50. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-10 (review-2026-12-06-3, AC-11): feature ADR-0001 and ADR-0006 still describe "the ten largest series at the latest sample point". Add a dated amendment that points to cli.md D5 (review F-02). — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-11 (review-2026-12-06-3, AC-21): no test covers the ignore-revs symlink walk's refusal of a link loop, an absolute target or a target that leaves the tree (`src/git/ignoreRevs.ts:85`, `:94`, `:96`). Add fixture cases. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-12 (review-2026-12-06-3): `src/cli/main.ts:113-119` takes the shadow config's common dir from a value captured in the port wrapper, with a fallback that is wrong for a linked worktree. Bind it from `pre.repo.commonDir`. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
- [ ] Review finding I-13 (review-2026-12-06-3, AC-21): an ignore-revs name with a trailing `/` or `/.` after a file is used, though `git blame` cannot open it (`src/git/ignoreRevs.ts:98-99`). Treat it as missing. — owner: Serhii Serdiuk, due: no later than 2027-01-31. Deferred at review; see `_review/review-2026-12-06-3.md`
