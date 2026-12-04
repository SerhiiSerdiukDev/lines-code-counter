---
status: Draft
owner: "Serhii Serdiuk"
updated_at: "2026-12-04"
depth: "medium"
---

# Idea brief — lines-code-counter

## 1. Raw idea

> Потрібно рахувати рядки коду у GitHub репозиторії. Результат має бути у вигляді HTML сторінки. Мають бути таблиці і графіки. Має бути розбивка по типам файлів, юзерам які робили останній коміт. Графік має відображати зміни у часі по місяцям і по рокам.
> Кінцева ціль бачити якого типу коду більше чи менше, хто більше чи менше коду закомітив. Один графік у вигляді lines, інший - stacked columns.

## 2. Problem

A team lead has no easy way to see what a large, long-lived codebase is made of: how much code exists per file type, whose authored lines make up the code that is still alive, and how that composition changed month by month and year by year. *(owner-reported)*

Desired observable outcome: one self-contained HTML report per repository that shows:
- tables with line counts broken down by file type and by author; *(owner-reported)*
- a **line chart** and a **stacked-column chart** of change over time, at monthly and yearly granularity. *(owner-reported)*

Accepted definition of "who wrote how much": each surviving line belongs to the author who last changed it (blame-style attribution). The alternatives considered were the last committer of the whole file, and added/removed lines (churn). *(owner decision)*

No existing tool was tried, so no specific shortcoming of an existing tool has been observed. *(owner-reported)*

## 3. Users

- **Primary:** a team lead who looks at the team's work repositories. *(owner-reported)*
- **Target repositories:** a large SaaS UI product with 5–6 years of history. The exact commit count and size are **not established**. *(owner-reported / unknown)*
- **Use:** a codebase overview, i.e. composition, trends and concentration of authorship. It is explicitly **not** a tool for judging or comparing individual developers' performance. *(owner decision)*
- The developers whose names appear in the report are affected indirectly but are not users. *(assumption)*

## 4. Why now

No external trigger or deadline has been established. The motivation is the owner's wish to have their own tool that they can adapt to their needs. *(owner-reported)*

## 5. Out of scope

- **Hosted web service:** out of scope. The tool is a locally run CLI that produces a static HTML file; no server, hosting or auth layer. *(owner decision)*
- **GitHub Action / Pages publishing:** not part of this idea. *(owner decision; may be revisited later)*
- **Performance evaluation of people:** out of scope. LOC-per-person is presented as an overview of the codebase, not as a measure of productivity. *(owner decision)*
- **Churn metrics (added/removed lines per commit):** not the attribution model. *(owner decision)*
- **Noise files:** lock files, generated code, build output, vendored code, binaries and images are excluded by default; the user can add their own ignore patterns. *(owner decision)*

Constraints to preserve: input is a Git repository hosted on GitHub; private repositories are accessed through the operator's own local git access. *(owner decision)*

## 6. Risks

1. **Cost of computing blame over history on a large 5–6-year repository (weakest assumption).** Time series of blame-attributed lines need blame state at many historical points (about 60–72 monthly points). On a large SaaS UI repository this may take a long time. The size is unknown and nothing has been measured. Reversible: sampling interval, caching and incremental approaches are design choices. *(assumption)*
2. **Author identity fragmentation.** One person may appear under several names or emails, which splits their lines across rows. *(assumption; common in long-lived repos, not observed here)*
3. **Default ignore list misses repo-specific noise** (e.g. snapshots, generated API clients, SVG-as-code), which skews the per-type and per-author numbers. Mitigated by the user's own ignore patterns. *(assumption)*
4. **Misreading the per-author numbers as productivity.** Even with an overview purpose, a table of lines per person can be read as a ranking. *(assumption)*
5. **Bulk changes** such as mass reformatting, file moves or codemods reassign blame to whoever made them. *(assumption)*

Evidence ledger:

| Claim / question | Class | Source / origin | Finding / limit |
|---|---|---|---|
| Blame-over-time by author and by extension is an established technique and already exists as open source | source-verified | https://github.com/erikbern/git-of-theseus (web search result, 2026-12-04) | Produces cohort/author/extension data and PNG plots (stack plot, line plot); no HTML report with tables. README itself not fetched in full |
| A JS port exists with `--only` / `--ignore` filtering | source-verified | https://github.com/extoci/theseus (web search result, 2026-12-04) | Seen only via search summary; not run |
| Target repo is large, 5–6 years of history | owner-reported | interview answer | No commit or file count supplied |
| Owner has not tried existing tools | owner-reported | interview answer | — |

Critique: no independent `devils-advocate` run. The change is a local, read-only, reversible tool with no public contract or access change, so the risk did not warrant one. The risks above come from inline review.

## 7. Recommendation

**Direction (owner-accepted):** build our own local CLI tool. It takes a GitHub repository, computes blame-attributed line counts at the current state and at historical monthly points, and generates one static HTML report containing:
- tables by file type and by author;
- a line chart and a stacked-column chart of change over time, at monthly and yearly granularity;
- default noise exclusions plus user-defined ignore patterns.

**Intended result:** the team lead opens one HTML file and can see which kinds of code are growing or shrinking and whose authored code makes up the living codebase, over the history of the project.

**Major tradeoff:** blame attribution gives the most accurate "who owns the current code" picture, at the cost of compute time on a large history.

**Rejected alternative:** reuse `git-of-theseus` as-is. It is a credible reuse option (blame-over-time by author and extension), but it renders PNG plots rather than an HTML report with tables, and the owner explicitly wants a tool of their own to customise. It stays a reference for the approach. *(owner decision)*

**Not chosen:** a first evidence step of trial-running an existing tool on the work repo to measure runtime. Its performance question moves to the spec as a nonblocking open question.

Outcome: ready-for-specify

Next action: `/sdd:specify lines-code-counter`

## 8. Open questions

| Question | Consequence | Blocking? | Verification action | Owner |
|---|---|---|---|---|
| How large is the target repo (commits, files, LOC), and how long does history blame take on it? | Sets performance requirements and the sampling/caching approach | Nonblocking | Measure `git rev-list --count HEAD` and the tracked file count on the work repo; time a blame run at specify/design | Serhii Serdiuk |
| How to merge one person's multiple names/emails (e.g. `.mailmap`, a config alias list)? | Per-author rows may be split | Nonblocking | Decide in specify | Serhii Serdiuk |
| Which branch is analysed (default branch assumed) and does "change over time" follow first-parent history? | Affects which commits are monthly sample points | Nonblocking | Decide in specify | Serhii Serdiuk |
| Is "file type" the file extension, a language mapping, or both? | Changes how the type tables group files | Nonblocking | Decide in specify | Serhii Serdiuk |
| What exactly the over-time charts plot (totals by type, by author, or switchable) | Defines chart series | Nonblocking | Decide in specify | Serhii Serdiuk |
