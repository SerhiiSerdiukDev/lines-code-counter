---
id: T1
title: "Register every CLI error code with its exit number, the shared value types and the runtime dependencies"
layer: "domain"
deps: []
blocks: ["T2", "T3", "T4", "T5", "T6", "T7", "T8", "T10"]
acs: []
files_hint: ["src/shared/errors.ts", "src/shared/types.ts", "src/shared/quote.ts", "src/shared/index.ts", "package.json", "package-lock.json", "test/unit/shared/"]
owner: "Serhii Serdiuk"
estimate: "S"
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

# T1 — Register every CLI error code with its exit number, the shared value types and the runtime dependencies

## Place in the sequence

- **Blocked by:** none · **Blocks:** T2 — Parse and shape-validate the JSON configuration file and reject ali…, T3 — Define the default noise patterns, validate ignore patterns and mer…, T4 — Parse the lcc command line into RunOptions, resolve the report path…, T5 — Classify file types and decide which tree entries are counted, T6 — Resolve each commit to one author by mailmap plus alias list and re…, T7 — Select one sample point per UTC month along the first-parent timeli…, T8 — Aggregate per-path line counts into the composition at a sample poi…, T10 — Build the isolated git process runner and the preflight probes for … · **Wave:** 1, no dependencies — starts first.
- **Lane:** shares `package-lock.json, package.json` with T22 — serialized.

## Why (user story)

> **As a** team lead
> **I want** the tool to stop with a plain explanation when the path, the clone, my options or my environment are not usable
> **So that** I can fix the cause instead of getting a wrong or partial report
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

Every later task raises its stop through one registered `AppError` code with a fixed exit number, so the «one plain explanation» of US-08 has a single source.

## Inlined context

> - Errors are thrown as `new AppError(code, message)` from `src/shared/errors.ts`, with each code added to `ErrorCode` and `EXIT_CODES`. `run()` prints one `lcc: …` stderr line and never calls `process.exit`.
>
> — `sad.md §2, Conventions, errors, verbatim` · full text: [sad.md](../sad.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Error handling | Every expected failure is `new AppError(code, message)`, with one stderr line naming the file, pattern, address or location and the reason. New codes cover usage, configuration file, ignore pattern, alias conflict, git missing, git too old (naming the found and the required version), not an analysable clone (not a clone, bare, no commits), incomplete clone (shallow, partial), output inside the repository, permission denied (read or write), git command failed, and internal totals mismatch. Exit-code numbers are part of the CLI contract, fixed by `api` in `contracts/cli.md` | `src/shared/errors.ts`; CLAUDE.md §Conventions |
>
> — `sad.md §8, Error handling, abridged` · full text: [sad.md](../sad.md)

> └── shared/     AppError + ErrorCode/EXIT_CODES, shared value types (CommitSha, RelPath, AuthorKey)
>
> — `sad.md §5, shared module, abridged` · full text: [sad.md](../sad.md)

> **Untrusted text on the terminal.** A message may quote a path, a pattern, an address or a name taken
> from the repository or the configuration file. Such a value is printed as a JSON string literal
> (quoted, with control characters escaped), so it cannot inject terminal escape sequences (spec §6.1,
> abuse case «markup or script injected through file paths, author names or commit text»).
>
> — `contracts/cli.md §5, Untrusted text on the terminal, verbatim` · full text: [cli.md](../contracts/cli.md)

> Its runtime dependencies are `chart.js`, whose UMD file is read at render time (repo ADR-0004), and `ignore` (ADR-0004).
>
> — `sad.md §7, runtime dependencies, abridged` · full text: [sad.md](../sad.md)

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

The shared value types this task declares (in-memory only):

> Shared value types (`CommitSha`, `RelPath`, `AuthorKey`) live in `src/shared`
>
> — `data-model.md §Entities, shared value types, abridged` · full text: [data-model.md](../data-model.md)

## API contract

> | Exit | `ErrorCode` (repo form) | Neutral id | Raised when | Message template (after `lcc: `) | AC / flow |
> |---|---|---|---|---|---|
> | 0 | — | — | Success, `--help`, `--version` | — | AC-01, AC-02 |
> | 1 | *(any non-`AppError`)* | `internal.unexpected` | An unexpected exception | `internal error: <message>` (stack only with `--verbose`) | CLAUDE.md §Conventions |
> | 1 | `TOTALS_MISMATCH` | `analysis.totals_mismatch` | File-type, author and overall totals differ at a sample point or at the checked-out commit | `internal error: totals differ at <period> (file types <a>, authors <b>, overall <c>); no report written` | AC-04, NFR consistency, US-01/US-02 flows |
> | 2 | `USAGE` *(exists)* | `cli.usage` | Unknown option, missing option value, missing or extra `<repo>`, bad `--jobs` | `<reason>. Usage: lcc [options] <repo>` | flow 2 «invalid option» |
> | 3 | `CONFIG_INVALID` | `config.invalid` | The `--config` file is missing, unreadable, not valid JSON, or does not match §4.1 | `configuration file <path>: <problem>`. `<problem>` is one of `not found`, `cannot be read (<os reason>)`, `is not valid JSON (<parser message>)`, `<field path>: <what is wrong>` (e.g. `aliases[2].emails: expected a non-empty list of email addresses`), `unknown key "<key>"` | AC-22, US-08 flow |
> | 4 | `IGNORE_PATTERN_INVALID` | `config.ignore_pattern_invalid` | A pattern breaks a §4.3 rule | `ignore pattern <pattern> from <source> is not accepted: <rule>`. `<source>` is `the command line` or `<config path> ignore[<i>]` | AC-07, US-08 flow |
> | 5 | `ALIAS_CONFLICT` | `config.alias_conflict` | One address appears in two alias entries | `alias list in <path> maps <email> to two people: <name A> (aliases[<i>]) and <name B> (aliases[<j>])` | AC-15, US-08 flow |
> | 6 | `GIT_MISSING` | `git.missing` | `git` is not found on `PATH`, or cannot be started | `git was not found on PATH; install git and make sure the git command is reachable` | AC-20, US-08 flow |
> | 7 | `GIT_TOO_OLD` | `git.too_old` | `git --version` is below the supported minimum. The minimum is fixed at implement with the git adapter's flags (sad.md §2, §11). | `git <found> is too old; lcc needs git <minimum> or newer` | sad.md §8, US-08 flow |
> | 8 | `NOT_A_CLONE` | `repo.not_a_clone` | `<repo>` does not exist, is not inside a git repository, is a bare repository, or the repository has no commits | `<path> is not an analysable clone: <reason>`. `<reason>` is one of `the folder does not exist`, `it is not inside a git repository`, `it is a bare repository with no checked-out files`, `the repository has no commits` | AC-17, US-08 flow |
> | 9 | `INCOMPLETE_CLONE` | `repo.incomplete_clone` | The clone is shallow or partial | `<root> is a <shallow\|partial> clone; lcc needs the complete history and file contents locally. <how to complete>`. `<how to complete>` for shallow: `Complete it with "git fetch --unshallow", then run lcc again.` For partial: `Clone the repository again without --filter, then run lcc again.` lcc never runs these itself. | AC-18, US-08 flow |
> | 10 | `OUTPUT_INSIDE_REPO` | `output.inside_repository` | The report path (default or `--output`) is inside the repository's working tree or its git directory | `<output path> is inside the analysed repository <root>; lcc never writes into it. Choose a location outside it with --output` | AC-02c, US-08 flow |
> | 11 | `PERMISSION_DENIED` | `fs.permission_denied` | The clone cannot be read, or the output folder cannot be written (no permission, or it does not exist), with the team lead's own permissions | `cannot <read\|write> <path>: <reason>` | AC-19, US-08 flow |
> | 12 | `GIT_FAILED` | `git.command_failed` | A `git` command fails during the analysis (after preflight) | `git <subcommand> failed at <sample month> (<commit sha, 12 chars>)[ for <path>]: <first stderr line of git>` | flow 2 «failure during analysis», US-01 failure branch, sad.md §11 |
>
> — `contracts/cli.md §6, exit-code table, abridged` · full text: [cli.md](../contracts/cli.md)

> Every non-zero exit has these guarantees: no report is written, any existing file at the output path
> is left byte-for-byte unchanged (AC-02b), the temporary file and the temporary folder are removed,
> and the analysed repository is unchanged (AC-21).
>
> — `contracts/cli.md §6, non-zero exit guarantees, verbatim` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

No spec §5 AC is satisfied by this task on its own — it is the foundation the error-path ACs (AC-02c, AC-07, AC-15, AC-17–AC-20, AC-22) raise through. Its acceptance is the contract table in *API contract* above: every `ErrorCode` listed there exists and `exitCodeFor` returns exactly the number in the **Exit** column (`TOTALS_MISMATCH` → 1, `USAGE` → 2 unchanged, then 3…12 in table order).

## Checklist

- [ ] Extend `ErrorCode` and `EXIT_CODES` with the 11 new codes in the cli.md §6 order; keep `USAGE: 2`; never renumber — `src/shared/errors.ts`
- [ ] Declare branded or aliased value types `CommitSha`, `RelPath`, `AuthorKey` — `src/shared/types.ts`
- [ ] Add `quoteForTerminal(value)` = JSON string literal (quoted, control characters escaped) used by every message that echoes a path, pattern, address or name — `src/shared/quote.ts`
- [ ] Export the new symbols — `src/shared/index.ts`
- [ ] Add runtime dependencies `chart.js` and `ignore` (`npm install chart.js ignore`) — `package.json`, `package-lock.json`
- [ ] Unit tests: exit number per code; `quoteForTerminal` escapes `\u001b`, newline, quotes — `test/unit/shared/errors.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| A code is added later by a task | It takes the next free number (13…); existing numbers never move (cli.md §6) |
| A message echoes a value with an ANSI escape `\u001b[31m` | `quoteForTerminal` prints it escaped inside quotes, so the terminal is not affected |
| `TOTALS_MISMATCH` | Maps to exit 1, the same number as an unexpected error, but is an `AppError` (one stderr line, no stack) |

## Definition of Done

- [ ] `test/unit/shared/errors.test.ts` passes: every code maps to its cli.md §6 exit number
- [ ] `quoteForTerminal` unit tests pass for control characters and quotes
- [ ] `chart.js` and `ignore` are in `dependencies` and `npm ci` is clean
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
