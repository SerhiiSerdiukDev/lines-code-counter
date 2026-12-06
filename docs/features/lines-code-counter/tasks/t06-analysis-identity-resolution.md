---
id: T6
title: "Resolve each commit to one author by mailmap plus alias list and record alias overrides"
layer: "domain"
deps: ["T1"]
blocks: ["T14"]
acs: ["AC-13", "AC-14", "AC-15b"]
files_hint: ["src/analysis/identity.ts", "test/unit/analysis/identity.test.ts"]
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

# T6 — Resolve each commit to one author by mailmap plus alias list and record alias overrides

## Place in the sequence

- **Blocked by:** T1 — Register every CLI error code with its exit number, the shared valu… · **Blocks:** T14 — Walk the sample points with incremental re-blame, emit progress and… · **Wave:** 2, after its deepest dependency (T1, wave 1).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** one person's several names and email addresses counted as one author
> **So that** one person's code is not split across several rows
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

The pure rule that turns `git log` identity rows plus the alias list into one author key, display name and override list.

## Inlined context

>   - Author identity = the lower-cased email address after the repository's mailmap and the team lead's alias list are applied; the same name used with different addresses stays separate unless an alias says otherwise. The shown name is the one the alias list or mailmap gives, otherwise the name on that address's most recent commit. Alias list entries name people by email address.
>
> — `spec.md §1, Author identity, verbatim` · full text: [spec.md](../spec.md)

> 3. **Lines are attributed through their commit, and identity is resolved once per commit** ([ADR-0003](./adr/0003-resolve-authors-per-commit-from-one-mailmap-pinned-log-pass.md)). Blame contributes only "commit SHA → line count" per file. One streamed `git log` over every commit reachable from the checked-out commit gives each commit's raw author address and its mailmap-applied identity, with the mailmap pinned to the checked-out commit's `.mailmap`. The pure analysis core then applies the alias list on top; the alias list wins and its overrides are recorded (AC-13–AC-15b). This serves quality goal 1. It also keeps uncommitted `.mailmap` edits out of the figures (AC-21), because `git blame` itself applies the working-folder `.mailmap` (verified on git 2.54).
>
> — `sad.md §4, choice 3, verbatim` · full text: [sad.md](../sad.md)

> The resolution rule applied by `src/analysis` (pure):
>
> - If the raw address is in the alias list, the alias list's person is used. When the mailmap mapped that address elsewhere, an override is recorded and shown in the report (AC-15b).
> - Otherwise, if the mapped address is in the alias list, the alias list's person is used.
> - Otherwise the mapped identity is used.
> - The author key is the resulting lower-cased email. The display name is the alias list's name, else the mailmap's name, else the name on that key's most recent commit.
>
> — `adr/0003 §Decision outcome, ADR-0003 resolution rule, verbatim` · full text: [adr/0003](../adr/0003-resolve-authors-per-commit-from-one-mailmap-pinned-log-pass.md)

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
> | `authorKey` | `AuthorKey` (string) | unique per run | lower-cased email after the mailmap (pinned to the checked-out commit) and then the alias list, which wins (ADR-0003, AC-13–AC-15b) |
> | `name` | string | | shown as written, escaped in the report (AC-16b) |
> | `email` | string | | personal data: shown only in the author table, the author charts and the override notes (§8) |
>
> — `data-model.md §Entities, author, abridged` · full text: [data-model.md](../data-model.md)

> | Field | Type | Constraints | Notes |
> |---|---|---|---|
> | `sha` | `CommitSha` | unique | identity by SHA; no generated IDs (repo convention) |
> | `rawAuthorEmail` | string | | from the streamed `git log` identity pass |
> | `mailmapAuthorEmail` | string | | mailmap applied, pinned to the checked-out commit's `.mailmap` (AC-21) |
>
> — `data-model.md §Entities, commit, abridged` · full text: [data-model.md](../data-model.md)

## API contract

> - With no alias list, the analysed repository's own `.mailmap` still merges addresses. It is read as
>   of the checked-out commit, and the team lead configures nothing for it (AC-13; ADR-0003). The alias
>   list is applied on top of it.
> - Each person's author key is the lower-cased **first** address of the entry. Every listed address,
>   after the repository's mailmap is applied, counts for that person (AC-14; ADR-0003).
> - When an address that the repository's `.mailmap` assigns to one person is listed for a different
>   person here, **the alias list wins**. The report then lists the override: the address, the person the
>   mailmap named and the person the alias list names (AC-15b).
> - Listing the same address (compared lower-cased) in two entries is an `ALIAS_CONFLICT` (AC-15). This
>   holds even when the two entries have the same `name`. Listing it twice in one entry is harmless.
>
> — `contracts/cli.md §4.2, Alias semantics, verbatim` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-13 — cross-context

> **Given** an analysed repository whose own mailmap says two email addresses belong to one person
> **When** the team lead runs the tool
> **Then** that person appears as one author row and one chart series carrying the lines of both addresses, without the team lead configuring anything
>
> — `spec.md §5, AC-13, verbatim` · full text: [spec.md](../spec.md)

### AC-14 — cross-context

> **Given** a team lead whose alias list in their configuration file says that two email addresses belong to one person, and the analysed repository has no mailmap entry for them
> **When** the team lead runs the tool
> **Then** that person appears as one author in every table and chart, under the name the alias list gives, and the analysed repository is left unchanged
>
> — `spec.md §5, AC-14, verbatim` · full text: [spec.md](../spec.md)

### AC-15b — cross-context

> **Given** an analysed repository whose own mailmap assigns an email address to one person, and the team lead's alias list assigns the same address to a different person
> **When** the team lead runs the tool
> **Then** the alias list wins: the address's lines are counted for the person the alias list names, and the report notes that the alias list overrode the repository's own mapping for that address
>
> — `spec.md §5, AC-15b, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] Input type `IdentityRow = { sha, rawEmail, rawName, mappedEmail, mappedName, committerDateUtc }` (from T11) and the alias lookup from T2 (pass as plain data; do not import `config` — define the shape locally or in `shared`)
- [ ] `resolveAuthors(rows, aliases)` → `{ authorOf: Map<CommitSha, AuthorKey>, authors: Map<AuthorKey, { name, email }>, overrides: Override[] }` — `src/analysis/identity.ts`
- [ ] Apply the four ADR-0003 rules in order; display name precedence alias → mailmap → name on that key's most recent commit (by committer date, ties by sha)
- [ ] Record an override once per address when raw is in the alias list and mailmap mapped it to a different email
- [ ] Unit tests with `*@example.test` data only — `test/unit/analysis/identity.test.ts`

## Edge cases

| Case | Behaviour |
|---|---|
| `Bob@Example.test` and `bob@example.test`, no mailmap/alias | One author `bob@example.test` |
| Same name, two addresses, no alias | Two authors (spec §1) |
| Alias list lists the mailmap-*mapped* address only | Rule 2: alias person used, no override recorded |
| Mailmap maps raw to the same person the alias names | No override |
| Two commits by one key with different raw names | Name from the most recent commit, unless alias/mailmap gives one |

## Definition of Done

- [ ] `identity.test.ts` proves AC-13 (mailmap merge), AC-14 (alias merge + alias name), AC-15b (alias wins + override recorded)
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
