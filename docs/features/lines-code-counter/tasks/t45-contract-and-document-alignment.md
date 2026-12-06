---
id: T45
title: "Bring cli.md, sad.md, data-model.md and test-plan.md in line with the follow-up behaviour"
layer: "docs"
deps: ["T35", "T36", "T37", "T38", "T39", "T40", "T41", "T42", "T43", "T44"]
blocks: []
acs: []
files_hint: ["docs/features/lines-code-counter/contracts/cli.md", "docs/features/lines-code-counter/sad.md", "docs/features/lines-code-counter/data-model.md", "docs/features/lines-code-counter/test-plan.md"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06"
findings: ["G-11", "G-12", "G-18", "G-20", "G-21"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T45 — Bring cli.md, sad.md, data-model.md and test-plan.md in line with the follow-up behaviour

## Place in the sequence

- **Blocked by:** T35, T36, T37, T38, T39, T40, T41, T42, T43, T44 · **Source:** review 2026-12-06 (G-11, G-12, G-18, G-20, G-21), verdict Fix now.

## Definition of Done

cli.md §5 (sampling-only counts, no rendering phase), §6 row 8 reasons, §7 PERMISSION_DENIED cases, §9.2 D5 label and §9.4 empty state; sad.md and data-model.md record the ignore-revs temp folder, invalidNamesSkipped, D5 and the git isolation sources; test-plan.md has a row for every follow-up behaviour and the D5 wording.

## Findings (verbatim)

### G-11 [stage-1] cli.md §6 NOT_A_CLONE lists a closed set of reasons that the code no longer matches
- **Where:** `contracts/cli.md:159` (§6 row 8) and §7 row 7, against `src/git/repo.ts:38-50`. **AC:** AC-17, AC-19. Two reviewers found this independently.
- **Problem:** the row says `<reason>` is "one of" four fixed texts. After the F-11 fix the code also emits the dubious-ownership explanation and `git could not read it: <git stderr line>`. §7 does not say that an unreadable `.git` raises PERMISSION_DENIED naming its path.
- **Suggested:** add both reasons to §6 row 8. In §7, note the PERMISSION_DENIED cases, including the new ones from G-04 (folder that cannot be entered) and G-07 (`HEAD`, `objects/`, `refs/`).
- **Verdict:** **Fix now** (together with G-04 and G-07).

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-11, verbatim`

### G-12 [stage-1] test-plan.md was not updated for any follow-up behaviour
- **Where:** `docs/features/lines-code-counter/test-plan.md:5`, `:37-39`, `:49-51`, `:63-65`, `:82-91`. **AC:** AC-02, AC-05, AC-11, AC-15b, AC-17, AC-19, AC-20, AC-21.
- **Problem:** the AC→test map has no row for any of these: non-UTF-8 names skipped and counted (`test/integration/names/nonUtf8.test.ts`), new reports at 0600 and replaced reports keeping their mode (`test/integration/report/output.test.ts:54-68`), the empty-report note (`test/browser/report.browser.test.ts:338-360`), D5 departed-by-peak series and distinct labels, an override only on disagreement, ignore-revs pinned to HEAD (`test/integration/git/ignoreRevs.test.ts`), personal attributes shut out, unreadable `.git` and dubious ownership, and an unstartable git. The AC-11 unit row (`:63`) still says "the 10 largest at the latest sample point".
- **Suggested:** add a row for each behaviour with the test that proves it, including the rows for this review's fixes, and reword the AC-11 rows to the D5 rule.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-12, verbatim`

### G-18 [stage-1] cli.md §5 calls progress counts normative, but two phases print none and one phase is never emitted
- **Where:** `src/pipeline/run.ts:105`, `:110`, `src/cli/progressPrinter.ts:4-7` against `contracts/cli.md:130` (§5). **AC:** n/a (spec §6 progress NFR).
- **Problem:** "reading history" and "resolving authors" report `counts: []`, so a long identity pass prints a bare `lcc: resolving authors`. The "rendering" phase the contract lists is never emitted.
- **Verdict:** **Fix now: amend the contract (owner decision).** In cli.md §5, make `done/total` counts normative for the `sampling` phase only, allow the whole-history phases (`reading history`, `resolving authors`) to print without counts, and drop `rendering` from the phase list. The cadence NFR (a line at least every 10 s) still applies to every phase. The code does not change.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-18, verbatim`

### G-20 [stage-1] sad.md and data-model.md were not updated for the follow-up changes
- **Where:** sad.md:147, :336-337, :386, :403, :538, :556, :558; data-model.md:29, :115. **AC:** AC-05, AC-11, AC-21.
- **Problem:**
  - The second temp folder (the pinned ignore-revs copy, `src/cli/main.ts:65-70`, `src/git/ignoreRevs.ts:35`) is in cli.md:194 but missing from sad §7 ("only an empty temporary folder"), sad §8 Temporary files ("Two kinds") and the data-model at-rest table.
  - `invalidNamesSkipped` (`src/analysis/reportModel.ts:32-33`, spec AC-05) is missing from the sad §5 report model, the US-03 flow and the data-model `counted_file` exclusions.
  - The US-04 and US-05 read flows still say "the ten largest authors", against D5.
  - sad §8 Git process isolation does not mention `XDG_CONFIG_HOME` or `GIT_ATTR_NOSYSTEM` (`src/git/run.ts:52-53`), nor (after G-06) the neutralised repository-local attribute sources.
- **Suggested:** update these lines, so that the AC-05 non-UTF-8 branch and the D5 rule appear in the §6 flows.
- **Verdict:** **Fix now** (one documentation task, together with G-11, G-12 and G-21).

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-20, verbatim`

### G-21 [stage-1] cli.md §9 contradicts the empty-report state and the D5 label rule
- **Where:** `contracts/cli.md:248` (§9.2) and `:278` (§9.4), against `src/report/charts.ts:83-98`, `src/report/render.ts:11`, adr/0001:46. **AC:** AC-01, AC-11.
- **Problem:** §9.4 says the report always carries both charts with their switches. When no sample point has a counted line, the code replaces both charts with a note and inlines no script; only ADR-0001 records this. §9.2 says an author `Series.label` is the "display name", while D5 (`:264`, same contract) requires `Name <email>` for duplicate labels and for a real author named "Others".
- **Suggested:** add the empty-state exception to §9.4 (pointing to ADR-0001), and reference D5 in the §9.2 label comment.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-21, verbatim`
