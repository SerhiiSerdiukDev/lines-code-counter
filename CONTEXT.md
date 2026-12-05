---
status: Living
updated_at: "2026-12-05"
---

# Domain Context — lines-code-counter

## Glossary

- analysed repository — the local clone of a GitHub repository that the team lead points the tool at; it is only read, never changed. NOT the tool's own repository, and NOT a remote address: the tool never clones or fetches.
- author — the person a surviving line is attributed to: whoever last changed that line, after author aliases are merged. NOT the committer of the commit, and NOT the last person to touch the file as a whole.
- author alias — one of several names or email addresses that belong to the same person and are merged into one author, either by the analysed repository's own mailmap or by the team lead's alias list. NOT a separate author.
- composition — how the surviving lines of the analysed repository divide by file type and by author at a point in time. NOT a measure of anyone's productivity or output.
- file type — the lower-cased file-name extension of a tracked file (for example `.ts` and `.tsx` are two file types); files without an extension share one «(no extension)» type. NOT a programming language: no mapping groups several extensions together.
- granularity — whether the over-time charts show one value per month or one value per year. NOT the sampling of history, which is always monthly.
- ignore pattern — a path pattern that removes matching files from every count; the tool ships default ones for noise files and the team lead can add their own. NOT a change to the analysed repository's own ignore rules.
- noise file — a file that would distort composition if counted: lock files, generated code, build output, vendored code, binaries and images. NOT ordinary source that the team lead simply finds uninteresting; that is excluded with their own ignore pattern.
- report — the one self-contained HTML file the tool writes, holding the composition tables and the over-time charts; it opens offline. NOT a hosted page or dashboard.
- sample point — for one calendar month, the last commit on the analysed line of history made on or before the month's end; composition is measured at that commit. NOT every commit in the month.
- surviving line — a line that exists in a counted file at a given commit. NOT a line added or removed by some commit (churn).
- team lead — the person who runs the tool on their own machine against an analysed repository and reads the report. NOT the developers named in the report, who are affected by it but do not use it.
- yearly value — the composition at the last sample point of a calendar year (for the current year, the latest sample point). NOT the sum of that year's monthly values.

## Invariants

- At every sample point, the surviving lines summed by file type, summed by author, and counted in total are the same number.
- Every surviving line belongs to exactly one author and exactly one file type.
- The analysed repository is never changed by the tool: no checkout, no new files, no rewritten configuration.

## Out of scope

- Churn (lines added or removed per commit) · the brief chose last-changer attribution instead.
- Judging or ranking individual developers · the report describes the codebase, not people's performance.
