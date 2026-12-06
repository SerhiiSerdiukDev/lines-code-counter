---
status: living
updated_at: "2026-12-06"
---

# Roadmap — lines-code-counter

> **A decomposition, not a promise.** The overall idea broken into incremental steps: what each
> step is, where it comes from, how big it is — or that nobody has looked at it yet — and in which
> order, and parallel lanes, we walk them. **No dates** (except shipped history), **no scores** —
> order is the prioritization. The *solution* for any step lives in its `docs/features/<slug>/`
> spec, not here.

## Destination

A team lead runs one local command against a GitHub repository and opens one offline HTML report that shows which file types and whose surviving lines make up the codebase, and how that composition changed month by month and year by year.

## Steps

| # | Step | Source | Size | Status |
|---|---|---|:---:|---|
| 1 | Skeleton — the project builds, boots, and runs an empty test suite and lint in CI ([`_scaffold`](./features/_scaffold/)) | `architecture-map.md` §Stack | S | spec'd |
| 2 | Current-state snapshot — `lcc <repo>` writes one HTML report with blame-attributed line tables by file type and by author at HEAD, with default noise exclusions and user ignore patterns applied ([`lines-code-counter`](./features/lines-code-counter/)) | `idea-brief.md` §2. Problem + §5. Out of scope (Noise files) | M | shipped |
| 3 | History + line chart — monthly sample points on first-parent history, blamed at each, plotted as a line chart with a monthly / yearly switch ([`lines-code-counter`](./features/lines-code-counter/)) | `idea-brief.md` §7. Recommendation | M | shipped |
| 4 | Stacked-column chart — the same time series rendered as stacked columns, monthly / yearly ([`lines-code-counter`](./features/lines-code-counter/)) | `idea-brief.md` §2. Problem | S | shipped |
| 5 | Author aliases — one person's several names / emails collapse into one author row (git's native `.mailmap` plus an optional alias list in the config) ([`lines-code-counter`](./features/lines-code-counter/)) | `idea-brief.md` §6. Risks (2) | S | shipped |
| 6 | Scale to the target repo → see [Not yet specified](#not-yet-specified) | `idea-brief.md` §6. Risks (1) | fog | idea |

## Not yet specified

| Area | What we'd have to learn | Blocks | How it gets sharpened |
|---|---|:---:|---|
| Scale to the target repo | How big the work repo is (commits, tracked files, LOC) and how long the naive history run of step 3 takes on it — and therefore whether caching, incremental runs or a sparser sampling interval are needed at all, and which | 6 | Recon pass on the work repo: `git rev-list --first-parent --count HEAD`, tracked-file count, and a timed run of step 3's history blame. If the run is too slow, also decide the lever: sparser sampling, reuse of earlier results, or a limited history window; each changes AC-08, AC-10 and the glossary's monthly sampling in the `lines-code-counter` spec |

## Out of scope

- Hosted web service — the tool is a local CLI writing a static file (`idea-brief.md` §5).
- GitHub Action / Pages publishing — not part of this idea; may be revisited (`idea-brief.md` §5).
- Performance evaluation of people — per-author numbers are codebase composition, not productivity (`idea-brief.md` §5).
- Churn metrics (added / removed lines per commit) — not the attribution model (`idea-brief.md` §5).
- Ignoring bulk-change commits (`--ignore-revs-file`) — owner dropped it from v1; git still honours a repo's own `blame.ignoreRevsFile` config without any code from us.

## Open decisions

None open — D1–D3 were closed by the `lines-code-counter` spec (see below).

## Decisions so far

- TypeScript on Node 24 LTS, ESM → [`ADR-0001`](./adr/0001-use-typescript-on-node-24.md)
- Pipeline `cli → git → analysis → report` with light ports and adapters → [`ADR-0002`](./adr/0002-structure-as-pipeline-with-ports-and-adapters.md)
- Read git through the system CLI; no datastore → [`ADR-0003`](./adr/0003-read-git-via-system-cli-no-datastore.md)
- One self-contained HTML file with inlined Chart.js → [`ADR-0004`](./adr/0004-emit-one-self-contained-html-with-inlined-chartjs.md)
- Blame-style attribution: a surviving line belongs to its last author → [`idea-brief.md` §2](./idea-brief.md)
- History is sampled on first-parent → [`architecture-map.md` §Stack](./architecture-map.md)
- `git blame --line-porcelain` already applies `.mailmap`, so author aliases start from git's own support → `git help blame` (MAPPING AUTHORS)
- Noise exclusions ship inside the snapshot step rather than as a separate step → this roadmap (owner review)
- File type = the lower-cased file extension, no language mapping (D1) → [`spec`](./features/lines-code-counter/spec.md)
- Over-time charts switch between file type and author (D2) → [`spec`](./features/lines-code-counter/spec.md)
- Aliases = the repo's `.mailmap` plus an optional alias list in the tool's config; the alias list wins on conflict (D3) → [`spec`](./features/lines-code-counter/spec.md)
- Input is a local clone only; the tool never clones or fetches → [`spec`](./features/lines-code-counter/spec.md)

## Dependency graph

```mermaid
flowchart LR
  s1["1 · Skeleton"] -->|module layout, test harness, CLI entry| s2["2 · Snapshot"]
  s2 -->|reuses per-revision blame + aggregation| s3["3 · History + line chart"]
  s3 -->|renders the same time series| s4["4 · Stacked columns"]
  s2 -->|author key lives in the author aggregation| s5["5 · Author aliases"]
  s3 -->|needs a history run to measure| s6["6 · Scale (fog)"]
```

## Execution path

| Wave | Steps | Zone per step (why parallel-safe) | Unlocks |
|:---:|---|---|---|
| 1 | 1 | `.` — whole repo skeleton (`src/`, `test/`, CI — new) | 2 |
| 2 | 2 | `src/cli/` `src/config/` `src/git/` `src/analysis/` `src/report/` (new) — first walk of the whole pipeline | 3, 5 |
| 3 | 3 ∥ 5 | 3: `src/git/` sampling + `src/analysis/` time series + `src/report/` line chart (new) · 5: `src/config/` alias list + `src/analysis/` author key (new) — disjoint files; both touch `src/cli/main.ts` wiring only lightly | 4, 6 |
| 4 | 4 | `src/report/` stacked-column chart (new) | — |

## Shipped

| Step | Shipped | Link |
|---|---|---|
| 2 · Current-state snapshot | 2026-12-06 | [changelog](./features/lines-code-counter/changelog.md) |
| 3 · History + line chart | 2026-12-06 | [changelog](./features/lines-code-counter/changelog.md) |
| 4 · Stacked-column chart | 2026-12-06 | [changelog](./features/lines-code-counter/changelog.md) |
| 5 · Author aliases | 2026-12-06 | [changelog](./features/lines-code-counter/changelog.md) |
