---
status: Draft
owner: "Serhii Serdiuk"
reviewers: ["Tech Lead", "Security Lead"]
updated_at: "2026-12-05"
feature_size: "L"
surface: cli
contract_version: "0.1.0"
derived_from:
  - spec.md §4 US-01…US-08, §5 AC-01…AC-22, §6, §6.1
  - sad.md §4 choices 5–6, §5 report model, §6 flows, §7 monitoring, §8 crosscutting
  - data-model.md (no schema change; in-memory model + at-rest artifacts)
  - adr/0004, adr/0006, adr/0007
---

# CLI contract — lines-code-counter (`lcc`)

> Derived, not hand-written. Every flag, exit code, message and field below traces to the spec, the
> SAD or an ADR. [`api-sync-report.md`](./api-sync-report.md) lists the field origins and the drift
> check. `data-model.md` records no schema change, so this contract has no storage side.
> The `web-frontend` surface (the report) reads §9 of this contract. It does not define a contract of its own.

## 1. Purpose

`lcc` reads a complete local clone through the system `git` binary. It writes one self-contained,
offline HTML report about the codebase's composition: surviving lines by file type and by author at
the checked-out commit, and month by month and year by year along the first-parent history (spec §1,
US-01). The tool only reads the clone. The only file it writes is the report, outside the clone
(AC-02c, AC-21).

## 2. Synopsis

```
lcc [options] <repo>
lcc --help
lcc --version
```

One command, with no subcommands. `<repo>` is the only positional argument.

## 3. Arguments and options

Parsed by `node:util` `parseArgs` with `strict: true` and `allowPositionals: true`. An unknown option
or a missing option value is a `USAGE` error. A single-value option given twice keeps the **last**
value (`parseArgs` last-wins). Relative paths resolve against the current working directory.

| Argument / option | Short | Value | Default | Repeatable | Validation (failure → error code) | Origin |
|---|---|---|---|---|---|---|
| `<repo>` | — | path to a folder | — (required) | no | Exactly one positional is required (`USAGE`). The folder must exist and belong to a non-bare clone with commits (`NOT_A_CLONE`). It must be readable (`PERMISSION_DENIED`). A subfolder or a linked working copy resolves to its repository root (AC-17b). | US-01, AC-01, AC-17, AC-17b |
| `--output <path>` | `-o` | file path, or an existing folder | `./<repo-name>-lcc.html` | no | When `<path>` is an existing folder, the file `<repo-name>-lcc.html` is written inside it. Otherwise `<path>` is the report file itself. Its folder must exist and be writable (`PERMISSION_DENIED`), and must not be inside the analysed repository (`OUTPUT_INSIDE_REPO`). An existing file there is replaced atomically (AC-02). | AC-01, AC-02, AC-02b, AC-02c, AC-19 |
| `--config <path>` | `-c` | path to a JSON file (§4) | none: no file is read | no | The file must exist, be readable and match §4 (`CONFIG_INVALID`). The tool never looks for a configuration file on its own. | US-03, US-06, AC-06, AC-14, AC-22; ADR-0007 |
| `--ignore <pattern>` | `-i` | one pattern in ignore-file syntax | none | **yes**, one pattern per flag | Each pattern passes the §4.3 rules (`IGNORE_PATTERN_INVALID`). A pattern that starts with `-` must be given inline: `--ignore=-foo`. | US-03, AC-06, AC-07; ADR-0004 |
| `--jobs <n>` | `-j` | whole number ≥ 1 | number of available CPUs (`os.availableParallelism()`) | no | Must match `^[1-9][0-9]*$` (`USAGE`). It caps the concurrent `git blame` processes. It never changes the figures. | sad.md §8 Concurrency |
| `--verbose` | — | flag | off | no | — Prints per-phase timings at the end of the run, and the stack of an unexpected error. | sad.md §7, CLAUDE.md §Conventions |
| `--help` | `-h` | flag | — | no | — Prints the help text (§10.4) to stdout and exits 0 without validating the other options. | existing `src/cli/main.ts` |
| `--version` | `-v` | flag | — | no | — Prints the package version to stdout and exits 0. `--version` wins over `--help`. | existing `src/cli/main.ts` |

**`<repo-name>`** is the name of the resolved repository root folder (for a linked working copy, the
working copy's own top-level folder). Every character outside `[A-Za-z0-9._-]` is replaced by `-`,
runs of `-` collapse to one, and leading or trailing `-` and `.` are removed. An empty result becomes
`repository`. Example: `~/code/Web App/` → `Web-App-lcc.html`.

**Ignore-pattern sources** are merged into one case-sensitive matcher in this order: default noise
patterns, then `--config` `ignore`, then `--ignore` flags (ADR-0004). The report lists every pattern
with its source (AC-05, AC-06). The default noise list is owned by `src/config`, and the report shows it.

**Environment.** `lcc` reads no environment variables of its own. It finds `git` through `PATH`. It
starts every `git` child with the team lead's global and system git configuration switched off,
optional locks off and lazy fetching disabled (sad.md §8 Git process isolation). So a personal git
setting never changes the figures. `lcc` does not read stdin.

## 4. Configuration file

One UTF-8 JSON file, passed with `--config` (ADR-0007). A leading byte-order mark is ignored.
Comments and trailing commas are not valid JSON and are rejected.

### 4.1 Shape

```json
{
  "ignore": ["*.snap", "fixtures/"],
  "aliases": [
    { "name": "Test User", "emails": ["test.user@example.test", "tu@old-domain.example.test"] }
  ]
}
```

| Path | Type | Required | Rules | Error |
|---|---|---|---|---|
| (root) | object | yes | Only the keys `ignore` and `aliases` are allowed. An unknown key is an error that names the key. `{}` is valid. | `CONFIG_INVALID` |
| `ignore` | array of strings | no | Each string is one pattern, checked by §4.3. | `CONFIG_INVALID` (wrong type) · `IGNORE_PATTERN_INVALID` (bad pattern) |
| `aliases` | array of objects | no | One object = one person. | `CONFIG_INVALID` |
| `aliases[i].name` | string | yes | Non-empty after trimming. The report shows this name for the person (AC-14, AC-15b). | `CONFIG_INVALID` |
| `aliases[i].emails` | array of strings | yes | At least 1 address. Each is non-empty, has no whitespace and contains `@`. Addresses are compared lower-cased. The **first** address is the one the report shows next to the name. | `CONFIG_INVALID` |
| `aliases[i].<other>` | — | — | An unknown key is an error. | `CONFIG_INVALID` |

### 4.2 Alias semantics

- With no alias list, the analysed repository's own `.mailmap` still merges addresses. It is read as
  of the checked-out commit, and the team lead configures nothing for it (AC-13; ADR-0003). The alias
  list is applied on top of it.
- Each person's author key is the lower-cased **first** address of the entry. Every listed address,
  after the repository's mailmap is applied, counts for that person (AC-14; ADR-0003).
- When an address that the repository's `.mailmap` assigns to one person is listed for a different
  person here, **the alias list wins**. The report then lists the override: the address, the person the
  mailmap named and the person the alias list names (AC-15b).
- Listing the same address (compared lower-cased) in two entries is an `ALIAS_CONFLICT` (AC-15). This
  holds even when the two entries have the same `name`. Listing it twice in one entry is harmless.

### 4.3 Ignore-pattern rules

These apply to `--ignore` values and `ignore` entries alike (AC-07; ADR-0004). A pattern is rejected
when it:

1. is empty after trimming,
2. starts with `!` (re-including files is not supported),
3. contains a NUL character or a line break,
4. ends with an unescaped backslash.

Matching is against the path relative to the repository root, and it is case-sensitive. The analysed
repository's own `.gitignore`, `.git/info/exclude` and `core.ignoreCase` take no part.

## 5. Output streams

| Stream | When | Content |
|---|---|---|
| **stdout** | success | Exactly one line: the absolute path of the report file (AC-01). It is easy to use in scripts: `open "$(lcc ~/code/web-app)"`. |
| **stdout** | `--help` / `--version` | The help text / the version, then exit 0 |
| **stdout** | failure | Nothing |
| **stderr** | during the run | Progress, starting once the run has lasted 10 s and refreshed at least every 10 s (target: 5 s) (spec §6). Format: `lcc: <phase>[ <done>/<total> <unit>[, <done>/<total> <unit>]]`. The phases are `reading history` and `resolving authors` (whole-history passes, printed without counts) and `sampling` (sample points, plus paths blamed at the current point). On a TTY the line is rewritten in place. Otherwise each update is a new line. The wording of the phases is informative. The `lcc: ` prefix is normative, and so are the `done/total` counts of the `sampling` phase. The cadence (a line at least every 10 s once the run has lasted 10 s) applies to every phase (review G-18). |
| **stderr** | success | One final line: `lcc: report written` or `lcc: report written, replaced the existing file` (AC-02) |
| **stderr** | `--verbose`, success | Per-phase timings, one line each: `lcc: timing <phase> <ms> ms` |
| **stderr** | failure | **Exactly one** line `lcc: <message>` (§6). With `--verbose`, an unexpected (internal) error also prints its stack. |

**Untrusted text on the terminal.** A message may quote a path, a pattern, an address or a name taken
from the repository or the configuration file. Such a value is printed as a JSON string literal
(quoted, with control characters escaped), so it cannot inject terminal escape sequences (spec §6.1,
abuse case «markup or script injected through file paths, author names or commit text»).

## 6. Exit codes and errors

Every expected failure is `new AppError(code, message)` from `src/shared/errors.ts`. `run()` prints one
`lcc: <message>` stderr line and returns the mapped exit code. It never calls `process.exit`. Each code
has its own exit number. New codes take the **next free number** and are never renumbered. The neutral
id (`module.error_name`) is the cross-artifact name that tests and docs use. `ErrorCode` is the form the repo
uses.

| Exit | `ErrorCode` (repo form) | Neutral id | Raised when | Message template (after `lcc: `) | AC / flow |
|---|---|---|---|---|---|
| 0 | — | — | Success, `--help`, `--version` | — | AC-01, AC-02 |
| 1 | *(any non-`AppError`)* | `internal.unexpected` | An unexpected exception | `internal error: <message>` (stack only with `--verbose`) | CLAUDE.md §Conventions |
| 1 | `TOTALS_MISMATCH` | `analysis.totals_mismatch` | File-type, author and overall totals differ at a sample point or at the checked-out commit | `internal error: totals differ at <period> (file types <a>, authors <b>, overall <c>); no report written` | AC-04, NFR consistency, US-01/US-02 flows |
| 2 | `USAGE` *(exists)* | `cli.usage` | Unknown option, missing option value, missing or extra `<repo>`, bad `--jobs` | `<reason>. Usage: lcc [options] <repo>` | flow 2 «invalid option» |
| 3 | `CONFIG_INVALID` | `config.invalid` | The `--config` file is missing, unreadable, not valid JSON, or does not match §4.1 | `configuration file <path>: <problem>`. `<problem>` is one of `not found`, `cannot be read (<os reason>)`, `is not valid JSON (<parser message>)`, `<field path>: <what is wrong>` (e.g. `aliases[2].emails: expected a non-empty list of email addresses`), `unknown key "<key>"` | AC-22, US-08 flow |
| 4 | `IGNORE_PATTERN_INVALID` | `config.ignore_pattern_invalid` | A pattern breaks a §4.3 rule | `ignore pattern <pattern> from <source> is not accepted: <rule>`. `<source>` is `the command line` or `<config path> ignore[<i>]` | AC-07, US-08 flow |
| 5 | `ALIAS_CONFLICT` | `config.alias_conflict` | One address appears in two alias entries | `alias list in <path> maps <email> to two people: <name A> (aliases[<i>]) and <name B> (aliases[<j>])` | AC-15, US-08 flow |
| 6 | `GIT_MISSING` | `git.missing` | `git` is not found on `PATH`, or cannot be started (including a `PATH` entry that is a file, or a `git` symlink loop). A working folder that cannot be entered or no longer exists is not reported here: it raises `PERMISSION_DENIED` or `NOT_A_CLONE` naming that folder (review G-03, G-04). | `git was not found on PATH; install git and make sure the git command is reachable` | AC-20, US-08 flow |
| 7 | `GIT_TOO_OLD` | `git.too_old` | `git --version` is below the supported minimum, **git 2.45.0**: the newest flag the adapter relies on is `--no-lazy-fetch` (2.45.0; also `--attr-source` 2.41.0, `--diff-merges` 2.31.0). See sad.md §2. | `git <found> is too old; lcc needs git 2.45.0 or newer` | sad.md §8, US-08 flow, review F-08 |
| 8 | `NOT_A_CLONE` | `repo.not_a_clone` | `<repo>` does not exist, is not inside a git repository, is a bare repository, or the repository has no commits | `<path> is not an analysable clone: <reason>`. `<reason>` is one of `the folder does not exist`, `it is not inside a git repository`, `it is a bare repository with no checked-out files`, `the repository has no commits`, `git refuses it because it belongs to another user (dubious ownership). lcc ignores personal git settings, so a safe.directory entry there does not apply; run lcc as the owner of the repository.`, or `git could not read it: <first stderr line of git>` | AC-17, AC-19, US-08 flow, review F-11, G-11 |
| 9 | `INCOMPLETE_CLONE` | `repo.incomplete_clone` | The clone is shallow or partial | `<root> is a <shallow\|partial> clone; lcc needs the complete history and file contents locally. <how to complete>`. `<how to complete>` for shallow: `Complete it with "git fetch --unshallow", then run lcc again.` For partial: `Clone the repository again without --filter, then run lcc again.` lcc never runs these itself. | AC-18, US-08 flow |
| 10 | `OUTPUT_INSIDE_REPO` | `output.inside_repository` | The report path (default or `--output`) is inside the repository's working tree or its git directory | `<output path> is inside the analysed repository <root>; lcc never writes into it. Choose a location outside it with --output` | AC-02c, US-08 flow |
| 11 | `PERMISSION_DENIED` | `fs.permission_denied` | With the team lead's own permissions: the clone folder cannot be listed or entered; its `.git`, `HEAD`, `objects/` or `refs/` (the last two in the common git directory, for a linked working copy) cannot be read; or the report cannot be written: the output folder is missing or not writable, a folder sits at the target path, the disk or quota is full, the file name is too long, or the file is too large; or a run temporary folder (§8 One write) cannot be created in the OS temp directory (`TMPDIR`) | `cannot <read\|write> <path>: <reason>`. `<path>` is the first location that fails: the folder, the `.git` part, the output folder, the OS temp directory, or the report file itself for `it is a folder`, `the file name is too long` and `the file is too large` | AC-19, AC-02b, US-08 flow, review F-11, F-19, G-04, G-07, G-08, H-07 |
| 12 | `GIT_FAILED` | `git.command_failed` | A `git` command fails during the analysis (after preflight), including the whole-history passes and the pinning of `blame.ignoreRevsFile`, which fail «at» the checked-out commit | `git <subcommand> failed at <sample month> (<commit sha, 12 chars>)[ for <path>]: <first stderr line of git>` | flow 2 «failure during analysis», US-01 failure branch, sad.md §11 |

Every non-zero exit has these guarantees: no report is written, any existing file at the output path
is left byte-for-byte unchanged (AC-02b), the temporary file and the temporary folder are removed,
and the analysed repository is unchanged (AC-21).

## 7. Preflight order

The preflight runs before any history is read, cheapest check first. The **first** failure stops the
run (sad.md §4 choice 5, §8 Fail-closed order; ADR-0005).

| # | Check | Error code |
|---|---|---|
| 1 | Arguments parse; exactly one `<repo>`; `--jobs` valid | `USAGE` |
| 2 | `--config` file read and shape-validated (§4.1) | `CONFIG_INVALID` |
| 3 | All ignore patterns pass §4.3 (configuration file first, then the command line) | `IGNORE_PATTERN_INVALID` |
| 4 | Alias list has no address in two entries | `ALIAS_CONFLICT` |
| 5 | `git` reachable | `GIT_MISSING` |
| 6 | `git` version ≥ minimum | `GIT_TOO_OLD` |
| 7 | `<repo>` exists, can be listed and entered, and resolves to a non-bare repository root with commits. `PERMISSION_DENIED` names the first location this user cannot read: the folder itself, then `.git`, `HEAD`, `objects/` and `refs/` (review G-04, G-07, G-11); `NOT_A_CLONE` gives one of the §6 row 8 reasons | `NOT_A_CLONE` · `PERMISSION_DENIED` |
| 8 | Clone is neither shallow nor partial | `INCOMPLETE_CLONE` |
| 9 | Report path resolved (needs `<repo-name>`), outside the working tree and the git directory | `OUTPUT_INSIDE_REPO` |
| 10 | Report folder exists and is writable | `PERMISSION_DENIED` |

## 8. Guarantees and side effects

| Guarantee | Contract | Origin |
|---|---|---|
| Read-only | The analysed repository's refs, working folder, uncommitted changes and configuration are unchanged after any run, successful or not. Only read-only git plumbing runs, and nothing runs hooks. | AC-21, NFR read-only, sad.md §8 |
| Repository mailmap applies | The analysed repository's committed `.mailmap` merges authors with no option or configuration needed | AC-13, ADR-0003 |
| Committed history only | Uncommitted edits (including to `.mailmap`, `.gitattributes` and the files named by `blame.ignoreRevsFile`) never affect the figures. Every non-empty `blame.ignoreRevsFile` value set in the repository's configuration counts, as `git blame` counts them: an empty value is a no-op (git keeps the values in a sorted set, so it resets nothing), and a leading `:(optional)` is stripped. Each name is read literally, never as a pathspec, and is honoured only through its copy committed at the checked-out commit; a committed symlink is followed inside that commit's tree at any part of the path, and a missing or uncommitted copy is ignored. Personal and machine-wide git configuration and attribute files are never read, and neither are the repository-local attribute sources `.git/info/attributes` and a `core.attributesFile` set in the repository's configuration: only committed `.gitattributes` decide what is binary. | AC-21, ADR-0003, sad.md §8 Counted entries, review F-09, F-10, G-02, G-06, H-01, H-02, H-04 |
| One write | The only file left behind is the report. While running, `lcc` also creates one empty temporary folder in the OS temp directory (plus a second one holding the committed `blame.ignoreRevsFile` copies, when the repository configures any) and one temporary file beside the target. All are removed on success, on failure and on interrupt (best effort on `SIGINT`/`SIGTERM`); none is created once the run has ended. | sad.md §7, §8 Temporary files, review G-05 |
| Atomic replace | The report is rendered completely in memory, written to a temporary file in the target folder (`.lcc-<16 random hex>.tmp`: unpredictable, never an existing file, and of fixed length, so any legal report name fits), then renamed over the target. A failed or interrupted run never leaves a partial report, and only a temporary file `lcc` itself created is ever removed. A folder at the target path, a full disk or quota, a name past the file-system limit, a file too large or missing permission end in `PERMISSION_DENIED` («cannot write …»). | AC-02, AC-02b, review F-19, G-08 |
| Report file mode | A new report is created readable and writable by its owner only (`0600`), because it holds names and email addresses. A replaced report keeps the permission bits it had. | AC-02, spec §6.1, review F-16 |
| No network | `lcc` opens no network connection. Lazy fetching is disabled for `git`, and shallow and partial clones are refused before analysis. | AC-18, sad.md §2 |
| No credentials | `lcc` asks for, stores and uses no credentials. It acts with the team lead's own file permissions. | AC-19, spec §6.1 |
| Deterministic | The same clone at the same commit, with the same options, gives a byte-identical report. The report has no run timestamp, uses no locale-dependent number formatting, and orders ties by key ascending. | sad.md §4 choice 6, §8 Determinism, §11 accepted debt |
| `--jobs` is figure-neutral | Any `--jobs` value gives the same report | sad.md §8 Concurrency |

## 9. Report data block (consumed by the report surface)

The report is one HTML file (repo ADR-0004). `src/report` renders the **tables and notices as escaped
HTML** at generation time. The **charts** are drawn in the browser from one embedded JSON block that
holds the four precomputed chart views (ADR-0006). This block is the interface between the `cli`
surface and the `web-frontend` surface. `screens` and the browser-level tests read it.

### 9.1 Element

```html
<script type="application/json" id="lcc-data">{ …ReportData… }</script>
```

It is serialised with `<`, `>`, `&`, U+2028 and U+2029 escaped as `\uXXXX`, so repository text cannot
close the element (sad.md §8 Untrusted content). The content security policy allows only the report's
own inline script and style, by hash.

### 9.2 Schema

```ts
interface ReportData {
  schemaVersion: 1;
  views: {
    monthlyFileType: ChartView;
    monthlyAuthor: ChartView;
    yearlyFileType: ChartView;
    yearlyAuthor: ChartView;
  };
}

interface ChartView {
  granularity: 'monthly' | 'yearly';
  dimension: 'fileType' | 'author';
  /** Ascending, contiguous, no gaps. 'YYYY-MM' (monthly) or 'YYYY' (yearly), UTC. */
  periods: string[];
  /** ≤ 11 entries: up to ten named series selected and ordered by D5, then 'others' only when entries are left over. */
  series: Series[];
  /** totals[i] = surviving lines at periods[i]; same length as periods. */
  totals: number[];
  /** yearly only: the last year ends before December (its value is the checked-out commit's). Always false for monthly. */
  incompleteLastPeriod: boolean;
}

interface Series {
  /** fileType: '.ts' | '(no extension)'; author: author key (lower-cased email); others: '(others)'. */
  key: string;
  /** fileType: same as key; author: display name, or `Name <email>` where D5 needs distinct labels; others: 'Others'. */
  label: string;
  isOthers: boolean;
  /** Whole numbers ≥ 0, one per period. */
  values: number[];
}
```

### 9.3 Invariants (the browser script relies on these and computes nothing)

| # | Invariant | AC |
|---|---|---|
| D1 | Monthly `periods` run from the first commit's UTC month to the checked-out commit's UTC month, one per month. A month with no commit repeats the previous month's composition. | AC-08, AC-10 |
| D2 | A yearly value is the composition at that year's December sample point, or at the checked-out commit for the last year. It is never a sum. | AC-09, AC-09b |
| D3 | `incompleteLastPeriod` is `true` only for yearly views whose last year ends before December | AC-09b |
| D4 | For every period `i`: `Σ series[*].values[i] === totals[i]`. The file-type and author views of one granularity have identical `totals`. | AC-04, AC-12 |
| D5 | Series selection and order: first the keys present at the latest period (value there > 0), by that value descending; then the keys gone by the latest period, by their peak value over all periods descending; ties by `key` ascending in both groups. The first ten are named series; «others» is last and sums the rest, and exists only when there is a rest. Named labels are distinct: when two share a label, or a label is `Others`, those series use `Name <email>`. | AC-11, sad.md §8 Determinism, review F-02, F-17 |
| D6 | Size: 4 views × ≤ 11 series × ≤ periods. The full author and file-type lists appear only in the HTML tables. | NFR report size ≤ 5 MB, ADR-0006 |

### 9.4 HTML-rendered content the report must carry

`screens` owns the layout and states. This list is the content contract only. All repository-derived
text is escaped (AC-16b).

| Content | AC |
|---|---|
| Internal-use and personal-data notice on the first screen | AC-16 |
| Analysed repository root, checked-out commit SHA and its commit date (UTC) | AC-03, AC-17b |
| Table by file type and table by author: every row, its line count and its share of the total, largest first. Each author shows name and email. | AC-03, AC-03b |
| Composition framing next to the author table and each author chart (last changer, composition, not productivity) | AC-16 |
| Line chart and stacked-column chart, each with granularity and dimension switches, defaulting to monthly by file type. Exception: when no sample point has a counted line, a short note pointing at the ignore patterns in effect replaces both charts and their switches, and the report inlines no script (ADR-0001, review F-18, G-21). | AC-01, AC-08, AC-12 |
| Ignore patterns in effect, each with its source (default, configuration file, command line), and the number of files excluded as binary | AC-05, AC-06 |
| When any file at any sample point has a name that is not valid UTF-8: «N files skipped at one or more sample points: their names are not valid UTF-8» (singular: «1 file skipped at one or more sample points: its name is not valid UTF-8»), beside the binary count. N counts distinct names across every sample point, so a file that existed only in the past is disclosed too. Such files are never counted. | AC-05 (review F-12, H-05) |
| Alias overrides: address, the mailmap's person, the alias list's person (only when there are any) | AC-15b |

## 10. Examples

Placeholder data only.

### 10.1 First run (success)

```console
$ cd ~/reports
$ lcc --config ~/lcc.json --ignore '*.snap' ~/code/web-app
lcc: sampling 14/72 sample points, 1203/4410 paths blamed
lcc: report written
/home/test-user/reports/web-app-lcc.html
$ echo $?
0
```

### 10.2 Re-run to the same path (AC-02)

```console
$ lcc -o ~/reports ~/code/web-app/src
lcc: report written, replaced the existing file
/home/test-user/reports/web-app-lcc.html
```

### 10.3 Errors

```console
$ cd ~/code/web-app && lcc .
lcc: "/home/test-user/code/web-app/web-app-lcc.html" is inside the analysed repository "/home/test-user/code/web-app"; lcc never writes into it. Choose a location outside it with --output
$ echo $?
10

$ lcc --ignore '!vendor/' -o ~/reports ~/code/web-app
lcc: ignore pattern "!vendor/" from the command line is not accepted: re-including files with a leading ! is not supported
$ echo $?
4

$ lcc -c ~/lcc.json -o ~/reports ~/code/web-app
lcc: alias list in "/home/test-user/lcc.json" maps "test.user@example.test" to two people: "Test User" (aliases[0]) and "Other User" (aliases[3])
$ echo $?
5

$ lcc -o ~/reports ~/code/shallow-app
lcc: "/home/test-user/code/shallow-app" is a shallow clone; lcc needs the complete history and file contents locally. Complete it with "git fetch --unshallow", then run lcc again.
$ echo $?
9
```

### 10.4 Help text

```
Usage: lcc [options] <repo>

Writes one offline HTML report of how the surviving lines in <repo> divide by
file type and by author, now and month by month along its history.

Options:
  -o, --output <path>     report file, or a folder to write <repo-name>-lcc.html into
                          (default: ./<repo-name>-lcc.html; never inside <repo>)
  -c, --config <path>     JSON configuration file with "ignore" and "aliases"
  -i, --ignore <pattern>  extra ignore pattern (repeatable; "!" is not supported)
  -j, --jobs <n>          concurrent git blame processes (default: CPU count)
      --verbose           phase timings, and stacks for internal errors
  -h, --help              show this help
  -v, --version           show the version

Per-author figures describe the codebase's composition, not anyone's productivity.
```
