---
id: T3
title: "Define the default noise patterns, validate ignore patterns and merge all sources with their origin"
layer: "domain"
deps: ["T1"]
blocks: ["T13"]
acs: ["AC-05", "AC-06", "AC-07"]
files_hint: ["src/config/ignorePatterns.ts", "test/unit/config/ignorePatterns.test.ts"]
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

# T3 — Define the default noise patterns, validate ignore patterns and merge all sources with their origin

## Place in the sequence

- **Blocked by:** T1 — Register every CLI error code with its exit number, the shared valu… · **Blocks:** T13 — Declare the pipeline ports and run the fail-closed preflight in the… · **Wave:** 2, after its deepest dependency (T1, wave 1).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** lock files, generated code, build output, vendored code, binaries and images excluded by default, and to add my own ignore patterns
> **So that** the figures reflect the code the team actually maintains
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

Supplies the exact list of patterns in effect (default, configuration file, command line — each with its source) and rejects an unusable pattern before anything is analysed.

## Inlined context

> - Ignore patterns use the same syntax as the version-control tool's ignore files, matched against each file's path relative to the repository root, case-sensitively; re-including a file with a leading «!» is not supported, so the default noise exclusions cannot be silently undone (owner decision 2026-12-05, clarify).
>
> — `spec.md §1, ignore-pattern syntax decision, verbatim` · full text: [spec.md](../spec.md)

> 4. **Ignore patterns are matched in-process, case-sensitively, by the `ignore` library** ([ADR-0004](./adr/0004-match-ignore-patterns-in-process-with-the-ignore-library.md)). Default noise patterns, configuration-file patterns and command-line patterns become one matcher, a pure function of the relative path. Neither the analysed repository's own `.gitignore` nor its `core.ignoreCase` takes part. Validity (AC-07) follows a small, explicit rule set in `src/config`. Files `git` treats as binary are excluded separately, using git's own judgement (§8).
>
> — `sad.md §4, choice 4, verbatim` · full text: [sad.md](../sad.md)

> The validity rules (AC-07) live in `src/config`: a pattern is rejected when it is empty after trimming, starts with «!», contains a NUL or a line break, or ends with an unescaped backslash. The rejection names the pattern and the rule.
>
> — `adr/0004 §Decision outcome, ADR-0004 validity rules, verbatim` · full text: [adr/0004](../adr/0004-match-ignore-patterns-in-process-with-the-ignore-library.md)

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | The `ignore` library diverges from git for a pattern the team lead relies on | Low | Unit tests pin the default noise patterns and common user patterns; case-sensitive mode avoids the library's documented divergences. Using a library here is within the «never re-implement git» rule as scoped in §1 Decision overrides | Serhii Serdiuk |
>
> — `sad.md §11, ignore library risk, abridged` · full text: [sad.md](../sad.md)

> lock files, generated code, build output, vendored code, binaries and images excluded by default
>
> — `spec.md §4, US-03 noise categories, abridged` · full text: [spec.md](../spec.md)

**Not fixed upstream:** the concrete default glob list. Pick globs that cover each of the six categories above (e.g. `package-lock.json`, `*.lock`, `dist/`, `build/`, `vendor/`, `node_modules/`, `*.min.js`, `*.map`, `*.png`, `*.jpg`, `*.svg`, …) and pin each with a unit test (sad §11). Binaries are *also* excluded by git's own judgement in T12 — the image globs are not the only guard.

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> **Ignore-pattern sources** are merged into one case-sensitive matcher in this order: default noise
> patterns, then `--config` `ignore`, then `--ignore` flags (ADR-0004). The report lists every pattern
> with its source (AC-05, AC-06). The default noise list is owned by `src/config`, and the report shows it.
>
> — `contracts/cli.md §3, Ignore-pattern sources, verbatim` · full text: [cli.md](../contracts/cli.md)

> These apply to `--ignore` values and `ignore` entries alike (AC-07; ADR-0004). A pattern is rejected
> when it:
>
> 1. is empty after trimming,
> 2. starts with `!` (re-including files is not supported),
> 3. contains a NUL character or a line break,
> 4. ends with an unescaped backslash.
>
> Matching is against the path relative to the repository root, and it is case-sensitive. The analysed
> repository's own `.gitignore`, `.git/info/exclude` and `core.ignoreCase` take no part.
>
> — `contracts/cli.md §4.3, Ignore-pattern rules, verbatim` · full text: [cli.md](../contracts/cli.md)

> | Exit | `ErrorCode` (repo form) | Neutral id | Raised when | Message template (after `lcc: `) | AC / flow |
> |---|---|---|---|---|---|
> | 4 | `IGNORE_PATTERN_INVALID` | `config.ignore_pattern_invalid` | A pattern breaks a §4.3 rule | `ignore pattern <pattern> from <source> is not accepted: <rule>`. `<source>` is `the command line` or `<config path> ignore[<i>]` | AC-07, US-08 flow |
>
> — `contracts/cli.md §6, IGNORE_PATTERN_INVALID, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-05 — happy path

> **Given** a clone containing lock files, generated code, build output, vendored code, binary files and images alongside source files
> **When** the team lead runs the tool without any ignore options
> **Then** none of those noise files contribute lines to any table or chart, files the version-control tool treats as binary are excluded even when no pattern matches them, and the report lists the ignore patterns that were in effect and how many files were excluded as binary
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-06 — happy path

> **Given** a team lead who adds their own ignore pattern, for example for snapshot files, on the command line or in their configuration file
> **When** the tool runs
> **Then** files matching that pattern are excluded from every table and chart in addition to the default noise files, and the report lists the team lead's pattern among those in effect
>
> — `spec.md §5, AC-06, verbatim` · full text: [spec.md](../spec.md)

### AC-07 — error

> **Given** a team lead who supplies an ignore pattern that is not valid in the version-control tool's ignore-file syntax, or that starts with «!» to re-include files
> **When** the team lead runs the tool
> **Then** the tool stops before analysing anything, names the pattern it could not accept and why, and writes no report
>
> — `spec.md §5, AC-07, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Export `DEFAULT_NOISE_PATTERNS: readonly string[]` — `src/config/ignorePatterns.ts`
- [ ] `validatePattern(pattern, source)` applying the four §4.3 rules in order; the message names the pattern (via `quoteForTerminal`), its source (`the command line` or `<config path> ignore[<i>]`) and the broken rule
- [ ] `mergePatterns({ config: {path, patterns}, cli: patterns })` → `PatternInEffect[] = { pattern, source: "default" | "config" | "cli" }` in the order default → config → cli; validates config entries first, then CLI ones (cli.md §7 row 3)
- [ ] Unit tests: each default category matched by at least one pattern; each rule rejected with its message — `test/unit/config/ignorePatterns.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| `"   "` | Rejected: empty after trimming |
| `!vendor/` | Rejected: `re-including files with a leading ! is not supported` |
| `foo\` (trailing unescaped backslash) | Rejected; `foo\\` is accepted |
| Pattern with `\n` or NUL | Rejected |
| Same pattern given twice (config and CLI) | Accepted; listed twice with both sources |
| Bad pattern in config **and** on the CLI | The config one is reported (config validated first) |

## Definition of Done

- [ ] `test/unit/config/ignorePatterns.test.ts` proves AC-07 for each of the four rules and that the merged list keeps source and order (AC-06)
- [ ] every default noise category of AC-05 is pinned by a test
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
