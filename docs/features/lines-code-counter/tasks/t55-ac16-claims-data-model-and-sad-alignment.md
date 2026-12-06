---
id: T55
title: "Add the AC-16 claims to T16 and T17, and bring data-model.md, sad.md and ADR-0002 in line with the shipped behaviour"
layer: "docs"
deps: ["T46", "T47", "T48", "T49", "T50", "T51", "T52", "T53", "T54"]
blocks: []
acs: ["AC-16", "AC-10", "AC-08"]
files_hint: ["docs/features/lines-code-counter/tasks.json", "docs/features/lines-code-counter/tasks/t16-report-tables-and-run-settings.md", "docs/features/lines-code-counter/tasks/t17-report-charts-and-view-switcher.md", "docs/features/lines-code-counter/data-model.md", "docs/features/lines-code-counter/sad.md", "docs/features/lines-code-counter/adr/0002-re-blame-only-paths-touched-since-the-previous-sample-point.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06-2"
findings: ["H-10", "H-12", "H-13"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T55 — Add the AC-16 claims to T16 and T17, and bring data-model.md, sad.md and ADR-0002 in line with the shipped behaviour

## Place in the sequence

- **Blocked by:** T46, T47, T48, T49, T50, T51, T52, T53, T54 · **Source:** review 2026-12-06 second pass (H-10, H-12, H-13), verdict Fix now.

## Definition of Done

T16 and T17 claim AC-16 in tasks.json and their task files; data-model.md keys sample_point by month_utc with a non-unique commit FK, states the spec §1 rule and says the embedded block holds the four views; sad.md and the ADR-0002 rule text describe re-blame on a blob change and binary re-judging on a .gitattributes change, the US-08 flow and §8 fail-closed order put the unreadable-clone check first, and the §11 src/pipeline risk row is closed.

## Findings (verbatim)

### H-10 [stage-1] The tasks holding AC-16's "next to them" code and tests do not claim AC-16
- **Where:** `tasks.json:346`, `:369`; `tasks/t16-report-tables-and-run-settings.md:7`; `tasks/t17-report-charts-and-view-switcher.md:7`. **AC:** AC-16.
- **Problem:** only T15 claims AC-16, but the framing beside the author table (`src/report/tables.ts:52`, `tables.test.ts:99`) is T16 work, and the framing beside each chart (`src/report/charts.ts:71`, `charts.test.ts:52`) is T17 work. This is the same pattern as G-15/G-16.
- **Suggested:** add AC-16 to T16 and T17 in tasks.json and in their `tasks/*.md`.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-10, verbatim`

### H-12 [stage-1] data-model.md contradicts AC-10, the spec's sample-point rule, the code and cli.md §9
- **Where:** `data-model.md:45`, `:61`, `:106`, `:28`. **AC:** AC-10, AC-08.
- **Problem:** `COMMIT ||--o| SAMPLE_POINT`, `commit_sha PK`, `commitSha` "unique" and "the last first-parent commit of a UTC month" clash with AC-10 and spec §1. There a gap month reuses an earlier commit, and the point is "the first commit met walking back on or before month end". The code keys sample points by month (`src/analysis/samplePoints.ts:13-17`). Line 28 calls the embedded JSON the "report model", but cli.md §9 embeds only `ReportData` (the four views).
- **Suggested:** key `sample_point` by `month_utc` with a non-unique commit FK (`||--o{`), restate the rule as in spec §1, and say the embedded block holds the four views only.
- **Verdict:** **Fix now** (one documentation task with H-13).

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-12, verbatim`

### H-13 [stage-1] sad.md still disagrees with the code and cli.md in four places
- **Where:** `sad.md:562`, `:109`, `:643`, `:486`, `:558`, `:618`; ADR-0002 rule text. **AC:** AC-04, AC-05, AC-19.
- **Problem:**
  - `:562`: binary files are "evaluated only for new or changed paths", but the code re-judges every path when a committed `.gitattributes` changes (`src/pipeline/run.ts:143-147`).
  - `:109`, `:643` and ADR-0002: only new or touched paths are re-blamed, but the code also re-blames on a blob change (`run.ts:169-172`, G-01).
  - `:486`, `:558`: the US-08 flow puts the unreadable-clone branch after shallow/partial, and the §8 fail-closed order omits it. cli.md §7 row 7 and `src/git/repo.ts:116-130` check it first.
  - `:618`: the §11 risk row says architecture-map.md and CLAUDE.md do not list `src/pipeline`, but both now do.
- **Suggested:** amend those lines and the ADR-0002 rule text to the shipped behaviour, reorder the US-08 branch and the fail-closed list, and close the §11 row.
- **Verdict:** **Fix now** (one documentation task with H-12).

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-13, verbatim`
