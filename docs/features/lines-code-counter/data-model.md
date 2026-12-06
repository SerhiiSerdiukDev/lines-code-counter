---
status: Draft
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-05"
feature_size: "L"
---

# Data model — lines-code-counter

> **No schema change. No datastore.** `lcc` has no database, so it has no tables, columns,
> indexes or migrations ([repo ADR-0003](../../adr/0003-read-git-via-system-cli-no-datastore.md);
> `docs/architecture-map.md` sets `migration_tool: ""` and §Migrations says «N/A»). Every flow in
> `sad.md` §6 has one persist step: the report file (US-01). No flow implies a schema, an entity or an
> index (`sad.md` §6 flags). **This stage stages zero migrations.** That is a valid outcome.
>
> This document still records two things for downstream stages:
> (1) the data that exists **at rest**: what is read, what is written, and who owns each shape;
> (2) the **in-memory domain model** that `analysis` computes over. It is a conceptual map of plain
> TypeScript values, not a storage schema, and it is rebuilt on every run.

## At-rest data (no datastore)

| Artifact | Direction | Format | Owner of the shape | Lifetime |
|---|---|---|---|---|
| Analysed repository (local clone) | read only, never written | git object store via the system `git` CLI | git itself | the team lead's clone |
| Configuration file | read when its path is passed | JSON ([ADR-0007](./adr/0007-use-a-json-configuration-file.md)): ignore patterns and alias list | `src/config`; the field-level contract is fixed by `api` (`contracts/cli.md`) | the team lead's file |
| Report file | the only write, atomic (temp file + rename), outside the repository | one self-contained HTML file; its embedded `<script type="application/json">` block holds only the four precomputed chart views (`ReportData`, contracts/cli.md §9), while the tables, ignore patterns, counts and alias overrides are rendered as HTML ([ADR-0006](./adr/0006-precompute-every-chart-view-in-the-analysis-core.md), repo ADR-0004) | `src/analysis` (model) → `src/report` (rendering) | overwritten on each run |
| Temporary folder (empty work tree) | created and removed once per run | empty directory in the OS temp dir; it also holds the binary check's shadow git directory (sad.md §8 Counted entries) | `src/git` | one run |
| Temporary folder (pinned ignore-revs copies) | created and removed once per run, only when the repository configures `blame.ignoreRevsFile` | directory in the OS temp dir holding the committed copy of each configured file, `0600` | `src/git` (written), `src/cli` (created and removed) | one run |
| Report temp file | created next to the target as `.lcc-<16 hex>.tmp`, renamed or removed | HTML | `src/report` | one run |

Nothing is kept between runs. Reusing blame results across runs is a roadmap step 6 lever. If it is
built, repo ADR-0003 calls it «a cache, not a datastore». It would be a new design decision, and
nothing in this document anticipates it.

## ER diagram

<!-- Conceptual, in-memory domain model (sad.md §4–§5, §8 Identity / Counted entries / Time).
Not tables. Types are TypeScript-level; there is no DDL. -->

```mermaid
erDiagram
    AUTHOR ||--o{ COMMIT : "resolves (mailmap pinned + alias list)"
    COMMIT ||--o{ SAMPLE_POINT : "is sampled as (a gap month reuses an earlier commit)"
    SAMPLE_POINT ||--o{ LINE_COUNT : "holds"
    COUNTED_FILE ||--o{ LINE_COUNT : "is blamed into"
    COMMIT ||--o{ LINE_COUNT : "is attributed"
    AUTHOR {
        string author_key PK "lower-cased email after mailmap + alias list"
        string name
        string email
    }
    COMMIT {
        string sha PK
        string raw_author_email
        string mailmap_author_email
        string committer_date_utc
    }
    SAMPLE_POINT {
        string month_utc PK "YYYY-MM"
        string commit_sha FK "first-parent commit, not unique"
    }
    COUNTED_FILE {
        string path PK "relative to repository root"
        string file_type
    }
    LINE_COUNT {
        string sample_month_utc FK
        string path FK
        string commit_sha FK "commit blame attributes the lines to"
        int lines
    }
```

## Entities

These are in-memory value shapes, grouped by the aggregate that owns them in the pure `analysis` core.
There are no tables. Shared value types (`CommitSha`, `RelPath`, `AuthorKey`) live in `src/shared`
(`sad.md` §5).

### `author` (aggregate root: identity resolution)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `authorKey` | `AuthorKey` (string) | unique per run | lower-cased email after the mailmap (pinned to the checked-out commit) and then the alias list, which wins (ADR-0003, AC-13–AC-15b) |
| `name` | string | | shown as written, escaped in the report (AC-16b) |
| `email` | string | | personal data: shown only in the author table, the author charts and the override notes (§8) |

**Access patterns:** commit → author lookup through an in-memory map keyed by `authorKey`.
**Constraints:** alias-list conflicts are rejected in preflight (AC-15), not by a store.

### `commit` (owned by: identity pass)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `sha` | `CommitSha` | unique | identity by SHA; no generated IDs (repo convention) |
| `rawAuthorEmail` | string | | from the streamed `git log` identity pass |
| `mailmapAuthorEmail` | string | | mailmap applied, pinned to the checked-out commit's `.mailmap` (AC-21) |
| `committerDateUtc` | string (ISO) | | used to place sample points into UTC months (§8 Time) |

### `sample_point` (aggregate root: composition at a point in time)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `monthUtc` | string `YYYY-MM` | unique: the key, one per UTC month from the first commit's month to the checked-out commit's month | yearly views aggregate from these (ADR-0006) |
| `commitSha` | `CommitSha` | a first-parent commit, not unique | walking back from the checked-out commit along its first parent, the first commit met whose commit date is on or before the month's end (spec §1); a month with no commit of its own reuses that earlier commit, so its composition repeats (AC-10). The checked-out commit is the latest sample point |

**Invariant:** at every sample point, file-type total = author total = overall total (AC-04, AC-09;
§8 Totals invariant). A mismatch is an internal error and nothing is written.

### `counted_file` (owned by: sample point)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `path` | `RelPath` | unique within a sample point, valid UTF-8 | regular files only; ignored, binary, LFS-pointer, submodule and symlink entries are excluded (§8 Counted entries); a path whose name is not valid UTF-8 is excluded too and counted, once per distinct name across every sample point, in the report model's `invalidNamesSkipped` (AC-05, review H-05) |
| `fileType` | string | | from the path (AC-03) |

### `line_count` (owned by: sample point)

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `path` | `RelPath` | | |
| `commitSha` | `CommitSha` | | blame contributes only «commit SHA → line count» per file (ADR-0003) |
| `lines` | integer ≥ 0 | | blank lines count; carried over in memory between sample points unless the path was touched or its blob changed (ADR-0002, review G-01) |

## Indexes

None. There is no datastore. In-memory lookups (maps keyed by `CommitSha`, `RelPath` and `AuthorKey`)
are implementation details of `src/analysis` and `src/pipeline`. They are not designed here.

| Index | Columns | Query it serves |
|---|---|---|
| — | — | no persisted query exists (`sad.md` §6: the only persist step is the report file) |

## Test fixtures

No seeds and no migration fixtures. Tests follow the repo's existing patterns (CLAUDE.md §Tests):

- `createTempRepo()` in `test/helpers/tempRepo.ts` builds a real temp git repo with fixed
  `GIT_AUTHOR_*` / `GIT_COMMITTER_*` and isolated git config. Its default identity is
  `Test Author <author@example.test>` and already follows the PII guard.
- Unit tests for `analysis` pass plain data literals shaped like the entities above. Use only
  `*@example.test` addresses and `Test User`-style names.
