---
id: T11
title: "Read the first-parent timeline, the mailmap-pinned identity pass and the touched paths per interval"
layer: "infra"
deps: ["T10"]
blocks: ["T19"]
acs: ["AC-08", "AC-13", "AC-21"]
files_hint: ["src/git/history.ts", "src/git/identities.ts", "src/git/touched.ts", "src/git/tempDir.ts", "test/integration/git/history.test.ts"]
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

# T11 — Read the first-parent timeline, the mailmap-pinned identity pass and the touched paths per interval

## Place in the sequence

- **Blocked by:** T10 — Build the isolated git process runner and the preflight probes for … · **Blocks:** T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Wave:** 3, after its deepest dependency (T10, wave 2).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** a line chart of surviving lines over the repository's history, switchable between monthly and yearly and between file type and author
> **So that** I can see which kinds of code and whose code are growing or shrinking
>
> — `spec.md §4, US-04, verbatim` · full text: [spec.md](../spec.md)

> **As a** team lead
> **I want** one person's several names and email addresses counted as one author
> **So that** one person's code is not split across several rows
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

Gives the pipeline the commits to sample, who authored each commit (mailmap as committed at HEAD) and which paths must be blamed again.

## Inlined context

> **Chosen:** option 1. One process gives everything the analysis needs to resolve identities, apply the alias list and pick display names. It avoids a second protocol, and its behaviour was verified on git 2.54 (raw versus mapped fields, and pinning against a dirty `.mailmap`).
>
> — `adr/0003 §Decision outcome, ADR-0003, verbatim` · full text: [adr/0003](../adr/0003-resolve-authors-per-commit-from-one-mailmap-pinned-log-pass.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Temporary files | Two kinds, never inside the analysed repository: one empty temporary folder in the operating system's temporary directory, used as the empty work tree for the identity pass (ADR-0003) and the binary check, created once per run; and the report's temporary file next to the target. Both are removed when the run ends, on success or failure | `src/git`, `src/report` |
>
> — `sad.md §8, Temporary files, abridged` · full text: [sad.md](../sad.md)

> | Risk / debt | Severity | Mitigation | Owner |
> |---|---|---|---|
> | Mailmap pinning (empty work tree + `mailmap.blob`, ADR-0003) and attribute pinning for the binary check (`--attr-source`, §8) depend on git behaviour that may differ on the minimum supported git | Medium | Integration tests with a dirty `.mailmap` and a dirty `.gitattributes`; pin the minimum git version at implement and check it in the preflight (§8) | Serhii Serdiuk |
>
> — `sad.md §11, mailmap pinning risk, abridged` · full text: [sad.md](../sad.md)

> **Chosen:** option 1. It produces exactly the same per-file counts as option 2. Consider a path that no first-parent commit touched between two points, where any merge in that range had no net change to it against its first parent. Blame at the later point walks back into the earlier point with identical content, so it attributes every line identically. The blame work drops from files × points to roughly files at the first point plus files changed per month.
>
> — `adr/0002 §Decision outcome, ADR-0002, verbatim` · full text: [adr/0002](../adr/0002-re-blame-only-paths-touched-since-the-previous-sample-point.md)

> A path changed by at least one first-parent commit between two consecutive sample points, merges diffed against their first parent; only these and newly counted paths are blamed again (ADR-0002).
>
> — `sad.md §12, touched path, abridged` · full text: [sad.md](../sad.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `sha` | `CommitSha` | unique | identity by SHA; no generated IDs (repo convention) |
> | `rawAuthorEmail` | string | | from the streamed `git log` identity pass |
> | `mailmapAuthorEmail` | string | | mailmap applied, pinned to the checked-out commit's `.mailmap` (AC-21) |
> | `committerDateUtc` | string (ISO) | | used to place sample points into UTC months (§8 Time) |
>
> — `data-model.md §Entities, commit, abridged` · full text: [data-model.md](../data-model.md)

## API contract

Internal — no API surface.

## Acceptance criteria

### AC-08 — happy path

> **Given** a clone whose analysed history spans several calendar years
> **When** the team lead opens the line chart in the report
> **Then** the chart shows one point per month from the month of the first commit to the month of the checked-out commit (not the month of the run), the team lead can switch it to one point per year, and can switch its series between file types and authors without regenerating the report
>
> — `spec.md §5, AC-08, verbatim` · full text: [spec.md](../spec.md)

### AC-13 — cross-context

> **Given** an analysed repository whose own mailmap says two email addresses belong to one person
> **When** the team lead runs the tool
> **Then** that person appears as one author row and one chart series carrying the lines of both addresses, without the team lead configuring anything
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

### AC-21 — domain invariant

> **Given** an analysed repository with a known state before the run, including uncommitted changes in its working folder
> **When** the tool finishes, successfully or not
> **Then** the analysed repository's branches, checked-out files, uncommitted changes and configuration are exactly as before, and the report describes committed history only
>
> — `spec.md §5, AC-21, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `readTimeline(root, headSha)` — `git log --first-parent --format=%H%x00%cI <head>` streamed → `{ sha, committerDateUtc }[]` newest first — `src/git/history.ts`
- [ ] `createEmptyWorkTree()` / `removeEmptyWorkTree()` in the OS temp dir, once per run — `src/git/tempDir.ts`
- [ ] `readIdentities(root, headSha, emptyWorkTree)` — one streamed `git log` over all commits reachable from HEAD with raw (`%ae`/`%an`) and mapped (`%aE`/`%aN`) fields, `GIT_WORK_TREE=<empty dir>`, `-c mailmap.blob=<head>:.mailmap` only when that blob exists — `src/git/identities.ts`
- [ ] `touchedPaths(root, fromSha, toSha)` — union of paths changed by each first-parent commit in `from..to`, merges diffed against their first parent (`--first-parent --diff-merges=first-parent --name-only --no-renames --no-textconv --no-ext-diff`) — `src/git/touched.ts`
- [ ] Integration tests: dirty working-folder `.mailmap` does not change mapped fields; a path changed and reverted inside one interval *is* touched; a side-branch-only edit merged later is touched at the merge — `test/integration/git/history.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| No `.mailmap` at HEAD | Mapped = raw; no `mailmap.blob` set (avoids a missing-blob error) |
| `.mailmap` edited but uncommitted | Ignored (AC-21) |
| Path renamed in the interval | Both old and new paths are touched (`--no-renames`) |
| Merge with no net change to a path vs first parent | Not touched (ADR-0002) |
| Empty work tree folder left after a crash | Best-effort removal on success, failure and signal (cli.md §8) |

## Definition of Done

- [ ] `history.test.ts` proves the timeline order, mailmap pinning against a dirty `.mailmap` (AC-13, AC-21) and the touched-set rules
- [ ] no git command used here writes to the repository
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
