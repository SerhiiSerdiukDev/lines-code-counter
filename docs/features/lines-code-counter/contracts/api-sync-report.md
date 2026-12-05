---
status: Draft
owner: "Serhii Serdiuk"
updated_at: "2026-12-05"
feature_size: "L"
contract: cli.md
---

# API sync report — lines-code-counter

**Contract form:** `contracts/cli.md`. `sad.md` frontmatter `target_surfaces: [cli, web-frontend]` fixes
it: `cli` authors the command, flag and exit-code contract, and `web-frontend` (the report) consumes
its §9 data block. There is no HTTP surface, so no `openapi.yaml`. There are no async flows, so no
`events.md` (sad.md §6: «All flows are synchronous, in-process calls»; §8 Events N/A).

**Inputs read:** `data-model.md` ✓ (no schema change; at-rest artifacts + in-memory model) ·
`sad.md` §4–§8, §11 ✓ · `spec.md` §1, §4, §5, §6, §6.1 ✓ · `adr/0001`–`0007` ✓ · `src/shared/errors.ts`,
`src/cli/main.ts` ✓ (repo error registry and the existing CLI surface) · `.size` = L, `.route` = full.

**Decisions taken in this run (owner, 2026-12-05):**
- Exit codes: one exit number per `ErrorCode`, appended and never renumbered (cli.md §6).
- Default report name: `<repo-name>-lcc.html` in the working directory (cli.md §3).

## A. Field origins

Confidence: **high** = taken from an upstream artifact as written · **medium** = derived from upstream
intent, with the concrete form chosen here · **low** = inferred, needs confirmation.

### A.1 Arguments and options

| schema_path | origin | confidence |
|---|---|---|
| `<repo>` (positional, required) | spec AC-01, AC-17, AC-17b; sad.md §6 flow 1 «runs with clone path» | high |
| `<repo>` → repository root resolution | spec AC-17b | high |
| `--output` / `-o` | spec AC-01 («unless the team lead chose another location»), AC-02, AC-02c; sad.md §6 flow 1 | high |
| `--output` default `./<repo-name>-lcc.html` | AC-01 (working folder) + owner decision this run (file name) | medium |
| `--output` as an existing folder → default name inside | derived (usability; `<repo-name>` rule) | medium |
| `<repo-name>` sanitisation rule | derived here (a safe file name from a disk folder name) | medium |
| `--config` / `-c` | spec §1 «configuration file whose path the team lead passes»; ADR-0007 | high |
| `--ignore` / `-i` (repeatable) | spec §1 «extra ignore patterns can also be given on the command line», AC-06 | high |
| `--jobs` / `-j`, default CPU count | sad.md §8 Concurrency («overridable by a flag the `api` stage names»), §7 | high |
| `--jobs` validation `^[1-9][0-9]*$` | derived (positive whole number) | medium |
| `--verbose` | sad.md §7 Monitoring; CLAUDE.md §Conventions; existing `src/cli/main.ts` | high |
| `--help` / `-h`, `--version` / `-v` | existing `src/cli/main.ts` (scaffold) | high |
| last-wins for a repeated single-value option | Node 24 `util.parseArgs` docs (`multiple: false` → last-wins) | high |
| pattern merge order default → config → CLI | ADR-0004 («feed it the default, configuration-file and command-line patterns») | high |
| no env vars read; isolated git env | sad.md §4 choice 6, §8 Git process isolation | high |

### A.2 Configuration file (`--config`)

| schema_path | origin | confidence |
|---|---|---|
| root object, keys `ignore`, `aliases`; unknown key → error | ADR-0007 (shape and «unknown keys are an error») | high |
| `ignore[]` : string | ADR-0007; spec AC-06 | high |
| `aliases[].name` : string, **required**, non-empty | ADR-0007 left «whether `name` is required» to `api`. Required because AC-14 shows «the name the alias list gives» and AC-15 must «name both people» | medium |
| `aliases[].emails[]` : ≥ 1 string, contains `@`, no whitespace | ADR-0007 shape; spec §1 «alias list entries name people by email address». ≥ 1 (not ≥ 2) so a single-address entry can override the mailmap (AC-15b) | medium |
| addresses compared lower-cased | spec §1 author identity = lower-cased email; data-model `author.authorKey` | high |
| author key = lower-cased **first** address of the entry | data-model `author.authorKey` + AC-03 «shown by name and email». Choosing the *first* address is decided here | medium |
| same address in two entries → `ALIAS_CONFLICT` | spec AC-15 | high |
| UTF-8, leading BOM ignored | derived (robust JSON reading) | medium |

### A.3 Exit codes and errors

| schema_path | origin | confidence |
|---|---|---|
| exit 0 / 1 / 2 (`USAGE`) | existing `src/shared/errors.ts` (`USAGE: 2`, `INTERNAL_EXIT_CODE = 1`) | high |
| `CONFIG_INVALID` → 3 | sad.md §8 Error handling «configuration file»; AC-22 | high (code) / medium (number, owner decision) |
| `IGNORE_PATTERN_INVALID` → 4 | sad.md §8 «ignore pattern»; AC-07; rules from ADR-0004 | high / medium |
| `ALIAS_CONFLICT` → 5 | sad.md §8 «alias conflict»; AC-15 | high / medium |
| `GIT_MISSING` → 6 | sad.md §8 «git missing»; AC-20 | high / medium |
| `GIT_TOO_OLD` → 7 | sad.md §8 «git too old (naming the found and the required version)» | high / medium |
| `NOT_A_CLONE` → 8 | sad.md §8 «not an analysable clone (not a clone, bare, no commits)»; AC-17 | high / medium |
| `INCOMPLETE_CLONE` → 9 | sad.md §8 «incomplete clone (shallow, partial)»; AC-18 | high / medium |
| `OUTPUT_INSIDE_REPO` → 10 | sad.md §8 «output inside the repository»; AC-02c | high / medium |
| `PERMISSION_DENIED` → 11 | sad.md §8 «permission denied (read or write)»; AC-19 | high / medium |
| `GIT_FAILED` → 12 | sad.md §8 «git command failed»; §11 «the error names the path and the sample point» | high / medium |
| `TOTALS_MISMATCH` → 1 | sad.md §8 «internal totals mismatch» + «a mismatch is an internal error» | high |
| message templates | spec ACs («names the pattern … and why», «names the conflicting address and both people», …); sad.md §6 US-08 branches | high |
| `INCOMPLETE_CLONE` «how to complete» wording | AC-18 «and how to complete the clone» (wording chosen here) | medium |
| untrusted values printed as JSON string literals on stderr | spec §6.1 abuse case (untrusted repository text), extended from the browser to the terminal | medium |

### A.4 Output streams and guarantees

| schema_path | origin | confidence |
|---|---|---|
| stdout = absolute report path, one line | sad.md §7 «The final report path goes to stdout»; AC-01 | high |
| stderr final line `report written[, replaced the existing file]` | AC-02 «says it did so» | high (content) / medium (wording) |
| progress line on stderr, ≥ every 10 s after 10 s, target 5 s, phase + done/total | spec §6 NFR; sad.md §7, §8 Progress | high |
| progress rewritten in place on a TTY | derived (terminal convention) | medium |
| `--verbose` timings `lcc: timing <phase> <ms> ms` | sad.md §7 «per-phase timings» (format chosen here) | medium |
| one-write, temp folder + temp file removed | sad.md §7, §8 Temporary files, Report write | high |
| cleanup on `SIGINT`/`SIGTERM` (best effort) | AC-02b «fails for any reason» (an interrupt is a failure) | medium |
| deterministic, byte-identical report | sad.md §4 choice 6, §8 Determinism, §11 accepted debt | high |

### A.5 Report data block (§9)

| schema_path | origin | confidence |
|---|---|---|
| `<script type="application/json" id="lcc-data">` | repo ADR-0004 (embedded JSON); `id` chosen here | high / medium (`id`) |
| JSON escaping of `< > & U+2028 U+2029` | sad.md §8 Untrusted content | high |
| `schemaVersion: 1` | derived (versioning a consumed contract) | medium |
| `views.{monthly,yearly}{FileType,Author}` | ADR-0006 (four views); sad.md §5 report model | high |
| `ChartView.granularity`, `.dimension` | ADR-0006; CONTEXT.md «granularity» | high |
| `ChartView.periods` (`YYYY-MM` / `YYYY`, UTC, contiguous) | data-model `sample_point.monthUtc`; sad.md §8 Time; AC-08, AC-10 | high |
| `ChartView.series` (≤ 11, top 10 + «others») | ADR-0006; AC-11 | high |
| `ChartView.totals` | ADR-0006 «the total per period»; AC-04, AC-12 | high |
| `ChartView.incompleteLastPeriod` | ADR-0006 «incomplete-last-year flag»; AC-09b | high |
| `Series.key` (file type / author key / `(others)`) | data-model `counted_file.fileType`, `author.authorKey`; AC-03b | high |
| `Series.label` (display name for authors) | data-model `author.name` | high |
| `Series.isOthers` | AC-11 («others» series), so the script needs no string matching | medium |
| `Series.values` (whole numbers ≥ 0) | data-model `line_count.lines` (integer ≥ 0), summed | high |
| invariants D1–D6 | AC-04, AC-08–AC-12; sad.md §8 Determinism; NFR report size | high |
| HTML-rendered content list (§9.4) | sad.md §5 report model; AC-03, AC-05, AC-06, AC-15b, AC-16, AC-17b | high |

## B. Drift checklist

1. **Command ↔ data-model** *(core)* — ✓. Each input and output maps to a `data-model.md` at-rest
   artifact. `<repo>` → analysed repository (read only). `--config` → configuration file, whose
   «field-level contract is fixed by `api`» (now §4). `--output` → report file (atomic, outside the
   repository). The temporary folder and temporary file → cli.md §8. The §9 data block fields map to
   the `author`, `sample_point`, `counted_file` and `line_count` entities.
2. **Error code ↔ repo error definition** *(core)* — ✓ (with proposals). The repo form is the
   `ErrorCode` string-literal union plus the `EXIT_CODES` map in `src/shared/errors.ts`. Only `USAGE`
   (exit 2) exists today, and cli.md keeps it unchanged. The 11 new codes match the list in
   sad.md §8 one for one. They are this contract's **proposal**, to be added to `ErrorCode` /
   `EXIT_CODES` at `implement`. `TOTALS_MISMATCH` maps to 1, the same number as `INTERNAL_EXIT_CODE`.
3. **Validation ↔ constraint** *(core)* — ✓. Author key = lower-cased email (`author.authorKey`).
   `periods` = `YYYY-MM` UTC (`sample_point.monthUtc`). `values` = integers ≥ 0 (`line_count.lines`).
   File type = lower-cased last-dot extension or «(no extension)» (`counted_file.fileType`, AC-03b).
   The ignore-pattern rules are exactly the ADR-0004 set. No conflicting constraint was found.
4. **Contract ↔ sequence** *(supporting)* — ✓. Every `alt`/`else` branch in sad.md §6 flow 2, US-01
   and US-08 has an exit code: invalid option → `USAGE` · configuration file → `CONFIG_INVALID` ·
   pattern → `IGNORE_PATTERN_INVALID` · alias conflict → `ALIAS_CONFLICT` · git missing or too old →
   `GIT_MISSING` / `GIT_TOO_OLD` · not a clone, empty or bare → `NOT_A_CLONE` · shallow or partial →
   `INCOMPLETE_CLONE` · clone not readable / output not writable → `PERMISSION_DENIED` · output inside
   repository → `OUTPUT_INSIDE_REPO` · git error during analysis → `GIT_FAILED` · totals mismatch →
   `TOTALS_MISMATCH`. The cli.md §7 preflight order equals sad.md §8 Fail-closed order.

### Back-feed (coverage)

- **Every spec §5 AC → contract:** ✓. All 29 ACs (AC-01 … AC-22, including the b/c variants) are
  referenced in cli.md, either as an option or exit code (§3, §6), a guarantee (§8) or a data-block
  invariant or report content (§9). AC-13 was missing from the first pass. It was fixed in this run
  (§4.2, §8).
- **Every option → §4 user story:** ✓ for `<repo>`, `--output` (US-01), `--config`, `--ignore`
  (US-03, US-06). `--jobs`, `--verbose`, `--help`, `--version` have no user story. They trace to
  sad.md §7/§8 and the existing scaffold. **Accepted** (operational options, not product scope).
- **Sequence gaps** (an error the contract needs that no §6 flow shows):
  - G1. *Output folder does not exist* → `PERMISSION_DENIED` («cannot write <path>: the folder does
    not exist»). It falls under the US-08 «output location not writable» branch. **Accepted** as
    covered by that branch.
  - G2. *Interrupt (`SIGINT`/`SIGTERM`)* → temporary files removed, existing report untouched. It
    falls under AC-02b «fails for any reason» and flow 2 «failure during analysis». **Accepted**.
  - G3. *Untrusted text on the terminal* (stderr messages quote repository paths and names). No AC
    covers the terminal; AC-16b covers only the browser. cli.md §5 escapes these values as JSON string
    literals. **Accepted**, and noted for the light security review in `review` (spec §6.1).
- **Orphan sequences:** none. The report-reading flows (flow 3, US-04 line chart, US-05, US-07) map
  to §9 (data block and HTML content), not to CLI options.

**Result:** core 3/3 ✓, supporting 1/1 ✓. One finding was fixed in the contract (AC-13), and three
supporting gaps were accepted. No run pause was triggered, and no upstream Open Question was raised.

## C. Follow-ups for downstream stages

- `tasks`: add the 11 `ErrorCode` members and their `EXIT_CODES` numbers (cli.md §6). Switch
  `parseArgs` to `allowPositionals: true` with the cli.md §3 options. Replace the `USAGE` string in
  `src/cli/main.ts` with the §10.4 help text.
- `implement`: fix the minimum git version (`GIT_TOO_OLD`, sad.md §11) and record it in cli.md §6.
- `screens`: lay out the §9.4 content and the chart states over the §9 data block.
- `plan-tests`: one exit-code assertion per cli.md §6 row, plus D1–D6 as `analysis` unit tests.
- Lint: no OpenAPI, so `spectral` does not apply. The contract is markdown, so `mermaid-check` is
  not needed (cli.md has no diagrams).
