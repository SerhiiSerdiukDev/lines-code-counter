---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-05"
feature_size: "L"
ticket: ""
---

# 0004 — Match ignore patterns in-process with the `ignore` library

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `design` pass

## Context

Noise files are excluded by default ignore patterns, and the team lead can add their own on the command line or in their configuration file (US-03). The spec fixes the semantics. Patterns use the version-control tool's ignore-file syntax and are matched case-sensitively against the path relative to the repository root. A leading «!» to re-include is rejected, and an invalid pattern stops the run before analysis (AC-05–AC-07; spec §1). Something has to evaluate these patterns against the paths listed at every sample point.

## Decision drivers

- Matching must be case-sensitive and must use only the tool's patterns. The analysed repository's own `.gitignore`, `.git/info/exclude` and `core.ignoreCase` must not change which files count (spec §1: only the repository's own *version-control* settings affect attribution; ignore rules are the tool's own).
- Invalid or «!» patterns are rejected before analysing, naming the pattern and the reason (AC-07).
- `analysis` is pure and unit-tested on plain data (repo ADR-0002). A matcher that is a pure function fits there.
- Bounded cost: the paths are evaluated at up to ~72 sample points.

## Considered options

1. **The `ignore` npm library, in-process.** Configure it with `ignorecase: false`, feed it the default, configuration-file and command-line patterns, and call it as a pure predicate on relative paths. Pattern validity is checked by an explicit rule set in `src/config`.
2. **Ask git with `git check-ignore --no-index --stdin`.** Write the tool's patterns to a temporary exclude file outside the repository and stream the listed paths through git.

## Decision outcome

**Chosen:** option 1. It is deterministic, needs no process or temporary file per sample point, and is untouched by the repository's own ignore rules or case setting. It also lives naturally in the pure core. Option 2 gives git's exact matcher, but git would also apply the repository's own `.gitignore`, `info/exclude` and `core.ignoreCase`, which is often true on macOS clones. Neutralising those needs extra workarounds, and git has no notion of an invalid pattern to report for AC-07.

The validity rules (AC-07) live in `src/config`: a pattern is rejected when it is empty after trimming, starts with «!», contains a NUL or a line break, or ends with an unescaped backslash. The rejection names the pattern and the rule.

## Consequences

**Positive**
- One matcher, built once per run from all three pattern sources, is reused at every sample point. Its behaviour is unit-testable on plain paths.
- The report can list exactly the patterns in effect (AC-05, AC-06), because they are the tool's own inputs.

**Negative**
- It adds a runtime dependency.
- It is a re-implementation of git's ignore semantics, not git itself. The library documents its known divergences from git only for case-insensitive mode, which this tool does not use. A set of unit tests pins the patterns the default list relies on.

**Neutral**
- Binary files are excluded separately using git's own binary judgement (SAD §8). The matcher covers only path patterns.

## Links

- Spec: [[../spec.md]] US-03; AC-05, AC-06, AC-07; §1 (ignore-pattern syntax)
- SAD: [[../sad.md]] §4, §8
- Related ADR: [[0007-use-a-json-configuration-file]] (the configuration file that carries the team lead's patterns)
