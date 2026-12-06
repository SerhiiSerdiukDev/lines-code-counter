---
id: T5
title: "Classify file types and decide which tree entries are counted"
layer: "domain"
deps: ["T1"]
blocks: ["T14"]
acs: ["AC-03b", "AC-05", "AC-06"]
files_hint: ["src/analysis/fileType.ts", "src/analysis/countedEntries.ts", "test/unit/analysis/fileType.test.ts", "test/unit/analysis/countedEntries.test.ts"]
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

# T5 — Classify file types and decide which tree entries are counted

## Place in the sequence

- **Blocked by:** T1 — Register every CLI error code with its exit number, the shared valu… · **Blocks:** T14 — Walk the sample points with incremental re-blame, emit progress and… · **Wave:** 2, after its deepest dependency (T1, wave 1).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** tables of surviving lines at the checked-out commit, by file type and by author, with counts and shares
> **So that** I can see which kinds of code dominate and whose authored lines make up the living code
>
> — `spec.md §4, US-02, verbatim` · full text: [spec.md](../spec.md)

> **As a** team lead
> **I want** lock files, generated code, build output, vendored code, binaries and images excluded by default, and to add my own ignore patterns
> **So that** the figures reflect the code the team actually maintains
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

The pure rules that say which file a line belongs to (its file type) and whether that file counts at all.

## Inlined context

>   - Counted entries: regular tracked files only. Submodule entries, symbolic links and large-file-storage pointer files are not counted. Blank lines in counted files are surviving lines like any other.
>
> — `spec.md §1, Counted entries, verbatim` · full text: [spec.md](../spec.md)

>   - File type = the part of the file name after its last dot, lower-cased (`x.d.ts` → `.ts`); a name whose only dot is its first character (`.eslintrc`) has «(no extension)».
>
> — `spec.md §1, File type, verbatim` · full text: [spec.md](../spec.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Counted entries | Regular files only, by tree mode (no symlinks, no submodules). Large-file-storage pointers are found by probing only small blobs for the pointer header. Binary files are those git's own numstat marks as binary, evaluated only for new or changed paths. That check runs with an empty work tree and the attribute source pinned to the sample point's commit (`--attr-source` / `GIT_ATTR_SOURCE`), so only committed `.gitattributes` affect it, never uncommitted edits (AC-21). Ignore patterns go through one case-sensitive matcher (ADR-0004). Blank lines count | `src/analysis`, `src/git` |
>
> — `sad.md §8, Counted entries, abridged` · full text: [sad.md](../sad.md)

> **Chosen:** option 1. It is deterministic, needs no process or temporary file per sample point, and is untouched by the repository's own ignore rules or case setting. It also lives naturally in the pure core. Option 2 gives git's exact matcher, but git would also apply the repository's own `.gitignore`, `info/exclude` and `core.ignoreCase`, which is often true on macOS clones. Neutralising those needs extra workarounds, and git has no notion of an invalid pattern to report for AC-07.
>
> — `adr/0004 §Decision outcome, ADR-0004, verbatim` · full text: [adr/0004](../adr/0004-match-ignore-patterns-in-process-with-the-ignore-library.md)

> Dependencies point inward. `analysis` and `config` import only `shared`. `pipeline` imports `analysis`, `config` and `shared`, and declares the ports that `git` and `report` satisfy structurally. Only `cli` imports adapters.
>
> — `sad.md §5, dependency direction, abridged` · full text: [sad.md](../sad.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `path` | `RelPath` | unique within a sample point | regular files only; ignored, binary, LFS-pointer, submodule and symlink entries are excluded (§8 Counted entries) |
> | `fileType` | string | | from the path (AC-03) |
>
> — `data-model.md §Entities, counted_file, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-03b — happy path

> **Given** a clone with tracked files that have no extension, such as build scripts named without one
> **When** the team lead opens the file-type table
> **Then** those files, and files whose only dot is the first character of their name (such as `.eslintrc`), are counted together under one «(no extension)» file type; a name with several dots takes the part after its last dot (`x.d.ts` counts as `.ts`); and files whose extensions differ only in letter case are counted under one lower-cased file type
>
> — `spec.md §5, AC-03b, verbatim` · full text: [spec.md](../spec.md)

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

## Checklist

- [ ] `fileTypeOf(path)` — basename after the last `/`; part after the last dot, lower-cased with leading `.`; a dot only at index 0, or no dot → `(no extension)` — `src/analysis/fileType.ts`
- [ ] `buildIgnoreMatcher(patterns: readonly string[])` using `ignore({ ignorecase: false })`; matches the repo-relative POSIX path — `src/analysis/countedEntries.ts`
- [ ] `isCounted(entry, { matcher, binary, lfsPointers })` — regular-file modes only (`100644`, `100755`), not matched, not in the binary set, not an LFS pointer
- [ ] Unit tests on plain data — `test/unit/analysis/`

## Edge cases

| Case | Behaviour |
|---|---|
| `x.d.ts` | `.ts` |
| `.eslintrc` | `(no extension)` |
| `Makefile` | `(no extension)` |
| `A.TS` and `b.ts` | Both `.ts` |
| `dir.v2/README` | `(no extension)` — dots in folder names are ignored |
| `file.` (trailing dot) | Not specified upstream — choose `(no extension)` and pin it with a test |
| Symlink `120000`, submodule `160000` | Not counted |
| Pattern `Dist/` on path `dist/a.js` | Not matched (case-sensitive) |

## Definition of Done

- [ ] `fileType.test.ts` proves every AC-03b example
- [ ] `countedEntries.test.ts` proves defaults + a user pattern exclude files (AC-05, AC-06) and the mode/binary/LFS rules
- [ ] `src/analysis` imports only `src/shared` and `ignore`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
