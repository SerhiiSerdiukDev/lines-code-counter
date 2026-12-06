---
id: T12
title: "List tree entries, detect binary and LFS-pointer files, and stream blame into commit-to-line counts"
layer: "infra"
deps: ["T10"]
blocks: ["T19"]
acs: ["AC-05", "AC-21"]
files_hint: ["src/git/tree.ts", "src/git/binary.ts", "src/git/lfs.ts", "src/git/blame.ts", "test/integration/git/snapshot.test.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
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

# T12 — List tree entries, detect binary and LFS-pointer files, and stream blame into commit-to-line counts

## Place in the sequence

- **Blocked by:** T10 — Build the isolated git process runner and the preflight probes for … · **Blocks:** T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Wave:** 3, after its deepest dependency (T10, wave 2).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** lock files, generated code, build output, vendored code, binaries and images excluded by default, and to add my own ignore patterns
> **So that** the figures reflect the code the team actually maintains
>
> — `spec.md §4, US-03, verbatim` · full text: [spec.md](../spec.md)

The per-sample-point reads: what files exist, which are binary or LFS pointers, and how many lines each commit still owns in a file.

## Inlined context

> - Attribution mode = the version-control tool's plain last-changer attribution: a line changed only in whitespace, or moved or copied from elsewhere, counts for whoever made that change. Only the analysed repository's own settings take part; the team lead's personal or machine-wide version-control settings never change the figures, so the same clone gives the same report on any machine (owner decision 2026-12-05, clarify).
>
> — `spec.md §1, attribution mode, verbatim` · full text: [spec.md](../spec.md)

>   - Noise detection = the default ignore patterns plus any file the version-control tool itself treats as binary; the repository's attribute files and «generated» header comments are not read.
>
> — `spec.md §1, noise detection, verbatim` · full text: [spec.md](../spec.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Counted entries | Regular files only, by tree mode (no symlinks, no submodules). Large-file-storage pointers are found by probing only small blobs for the pointer header. Binary files are those git's own numstat marks as binary, evaluated only for new or changed paths. That check runs with an empty work tree and the attribute source pinned to the sample point's commit (`--attr-source` / `GIT_ATTR_SOURCE`), so only committed `.gitattributes` affect it, never uncommitted edits (AC-21). Ignore patterns go through one case-sensitive matcher (ADR-0004). Blank lines count | `src/analysis`, `src/git` |
>
> — `sad.md §8, Counted entries, abridged` · full text: [sad.md](../sad.md)

> | Attribution accuracy | 100% match: per-file line counts at a commit equal the version-control tool's plain last-changer attribution for that file and commit (no whitespace-ignoring, no moved/copied-line detection, the analysed repository's own settings only) | integration test on a scripted fixture repository with known authors and dates, run once with and once without a hostile personal version-control configuration; both runs give identical figures |
>
> — `spec.md §6, Attribution accuracy NFR, verbatim` · full text: [spec.md](../spec.md)

> Stream `blame` output; run it with bounded concurrency.
>
> — `CLAUDE.md §Conventions, child processes, abridged` · full text: [CLAUDE.md](../../../../CLAUDE.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `path` | `RelPath` | | |
> | `commitSha` | `CommitSha` | | blame contributes only «commit SHA → line count» per file (ADR-0003) |
> | `lines` | integer ≥ 0 | | blank lines count; carried over in memory between sample points unless the path was touched (ADR-0002) |
>
> — `data-model.md §Entities, line_count, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-05 — happy path

> **Given** a clone containing lock files, generated code, build output, vendored code, binary files and images alongside source files
> **When** the team lead runs the tool without any ignore options
> **Then** none of those noise files contribute lines to any table or chart, files the version-control tool treats as binary are excluded even when no pattern matches them, and the report lists the ignore patterns that were in effect and how many files were excluded as binary
>
> — `spec.md §5, AC-05, verbatim` · full text: [spec.md](../spec.md)

### AC-21 — domain invariant

> **Given** an analysed repository with a known state before the run, including uncommitted changes in its working folder
> **When** the tool finishes, successfully or not
> **Then** the analysed repository's branches, checked-out files, uncommitted changes and configuration are exactly as before, and the report describes committed history only
>
> — `spec.md §5, AC-21, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `listTree(root, sha)` — `git ls-tree -r -z --full-tree <sha>` → `{ path, mode, blobSha }[]` — `src/git/tree.ts`
- [ ] `binaryPaths(root, fromSha | EMPTY_TREE, toSha, emptyWorkTree)` — `git diff --numstat -z --no-renames --no-textconv --no-ext-diff` with the attribute source pinned to `toSha`; `-\t-` rows are binary; only new/changed paths — `src/git/binary.ts`
- [ ] `lfsPointers(root, entries)` — `cat-file --batch-check` sizes, then read only small blobs (≤ 1 KiB) and test the `version https://git-lfs.github.com/spec/v1` header — `src/git/lfs.ts`
- [ ] `blameCounts(root, sha, path)` — `git blame --porcelain <sha> -- <path>` streamed; count lines per commit from the header groups; no `-w`, `-M`, `-C` — `src/git/blame.ts`
- [ ] Integration tests: binary file not matched by any pattern is reported; dirty uncommitted `.gitattributes` marking `*.txt` binary does not change the result; blame counts equal a plain `git blame` of the same file — `test/integration/git/snapshot.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| Path with spaces, quotes or newline | Handled via `-z` output; never shell-quoted |
| Empty file | Blame yields no lines → counted with 0 lines |
| Repository sets `blame.ignoreRevsFile` | Honoured (repository's own setting, spec §1) |
| A 3 GB blob | Never read by the LFS probe (size-gated) |
| Blame fails for one path | `GIT_FAILED` naming path, sample month and sha (cli.md §6) |

## Definition of Done

- [ ] `snapshot.test.ts` proves binary detection independent of patterns (AC-05), attribute pinning against a dirty `.gitattributes` (AC-21), and blame counts = plain `git blame`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
