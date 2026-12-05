---
id: T15
title: "Render the report shell: escaping, the embedded JSON block, the content security policy, the header and the notices"
layer: "ui"
deps: ["T9"]
blocks: ["T16", "T17"]
acs: ["AC-01", "AC-16", "AC-16b", "AC-17b"]
files_hint: ["src/report/escape.ts", "src/report/page.ts", "src/report/notices.ts", "src/report/style.ts", "test/unit/report/escape.test.ts", "test/unit/report/page.test.ts"]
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

# T15 — Render the report shell: escaping, the embedded JSON block, the content security policy, the header and the notices

## Place in the sequence

- **Blocked by:** T9 — Precompute the four chart views and define the ReportModel consumed… · **Blocks:** T16 — Render the composition tables, the ignore patterns in effect, the b…, T17 — Inline Chart.js and render the line and stacked-column charts with … · **Wave:** 4, after its deepest dependency (T9, wave 3).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** the report to explain what an author's line count means and does not mean
> **So that** whoever reads it does not mistake it for a measure of people's productivity
>
> — `spec.md §4, US-07, verbatim` · full text: [spec.md](../spec.md)

The safe frame every section is rendered into: nothing from the repository runs, nothing loads from outside, and the reader is told how to read author numbers.

## Inlined context

**Screen contract:** there is no `screens.md`/`design-system.md` for this feature; the report's content contract is `contracts/cli.md` §9.4 (below) and the reuse rules are the architecture map's. This task **creates** the shared primitives (escape helper, CSS tokens) — there is nothing earlier to reuse.

> The only UI is the **generated report**: a static HTML file, not an app. Reuse means: every new table or chart goes through the same `src/report/` renderer and helpers. Don't add a second chart library or a CSS framework.
>
> - **Component library / design system:** none. Small render helpers in `src/report/` (`table()`, `chart()` sections), to be scaffolded.
> - **Design tokens:** CSS custom properties in the single inlined `<style>` block in `src/report/` (to be scaffolded).
> - **Styling approach:** vanilla CSS, inlined. No Tailwind and no build step for the report.
> - **Shared primitives:** HTML-escape helper, the table renderer, and a Chart.js config builder for `line` and stacked `bar` (`scales.x.stacked` / `scales.y.stacked`).
> - **State / data-fetching:** none. Data is embedded as a JSON `<script type="application/json">` block that the chart init script reads.
> - **Closest UI precedent:** none yet. The first report feature sets it.
>
> — `docs/architecture-map.md §Frontend / UI foundation, reuse rules, verbatim` · full text: [architecture-map.md](../../../architecture-map.md)

> **Chosen:** one self-contained HTML file with Chart.js inlined. It meets the offline, single-file requirement and needs no report build, and Chart.js covers both required chart types.
>
> — `docs/adr/0004 §Decision outcome, repo ADR-0004, verbatim` · full text: [0004](../../../adr/0004-emit-one-self-contained-html-with-inlined-chartjs.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Untrusted content in the report | All repository-derived text is escaped by one helper before entering HTML. The embedded JSON is serialised with `<`, `>`, `&` and line separators escaped so it cannot close its `<script>` element. Chart labels are drawn on canvas by Chart.js. A content security policy meta tag sets `default-src 'none'` and allows only the report's own inline scripts and styles by hash, so no external resource or injected script can load (AC-01, AC-16b, offline NFR) | `src/report` |
> | Personal data | Names and emails appear only in the author table, the author charts and the alias-override notes. The first screen carries the internal-use, personal-data notice, and every per-author table and chart carries the composition framing (AC-16) | `src/report` |
>
> — `sad.md §8, Untrusted content, Personal data, abridged` · full text: [sad.md](../sad.md)

> | Offline report | 0 resources loaded from outside the report file when it is opened | automated check that the written report references no external address; manual open with network disabled before each release |
>
> — `spec.md §6, Offline report NFR, verbatim` · full text: [spec.md](../spec.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> ```html
> <script type="application/json" id="lcc-data">{ …ReportData… }</script>
> ```
>
> It is serialised with `<`, `>`, `&`, U+2028 and U+2029 escaped as `\uXXXX`, so repository text cannot
> close the element (sad.md §8 Untrusted content). The content security policy allows only the report's
> own inline script and style, by hash.
>
> — `contracts/cli.md §9.1, Element, verbatim` · full text: [cli.md](../contracts/cli.md)

> | Content | AC |
> |---|---|
> | Internal-use and personal-data notice on the first screen | AC-16 |
> | Analysed repository root, checked-out commit SHA and its commit date (UTC) | AC-03, AC-17b |
> | Composition framing next to the author table and each author chart (last changer, composition, not productivity) | AC-16 |
>
> — `contracts/cli.md §9.4, notices + header, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-01 — happy path

> **Given** a team lead has a complete local clone of a repository with history
> **When** the team lead runs the tool against that clone
> **Then** the tool writes one report file (in the folder the tool was run from, unless the team lead chose another location), tells the team lead where it was written, and the report opens in a browser with no network connection and shows the composition tables and both over-time charts
>
> — `spec.md §5, AC-01, verbatim` · full text: [spec.md](../spec.md)

### AC-16 — happy path

> **Given** any report the tool produced
> **When** the team lead or anyone they share it with reads the author table and the author charts
> **Then** the report states next to them that a line is counted for whoever last changed it, that the figures describe the codebase's composition, and that they are not a measure of anyone's productivity or contribution; and the report's first screen states that it contains contributors' names and email addresses and is meant for internal use
>
> — `spec.md §5, AC-16, verbatim` · full text: [spec.md](../spec.md)

### AC-16b — happy path

> **Given** an analysed repository whose file paths, author names or commit text contain markup or script
> **When** the team lead opens the report
> **Then** that content is shown as plain text exactly as written and nothing from the analysed repository runs in the browser
>
> — `spec.md §5, AC-16b, verbatim` · full text: [spec.md](../spec.md)

### AC-17b — happy path

> **Given** a team lead who points the tool at a subfolder of a clone, or at a linked working copy of a clone
> **When** the team lead runs the tool
> **Then** the tool analyses the whole repository that folder belongs to, and the report states which repository root it analysed
>
> — `spec.md §5, AC-17b, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `escapeHtml(text)` (`& < > " '`) and `jsonForScript(value)` (escape `<`, `>`, `&`, U+2028, U+2029 as `\uXXXX`) — `src/report/escape.ts`
- [ ] `renderPage({ title, sections, inlineScripts, dataJson })` — `<meta http-equiv="Content-Security-Policy">` with `default-src 'none'` and `script-src`/`style-src` `'sha256-…'` hashes computed from the exact inline bytes; `<script type="application/json" id="lcc-data">` — `src/report/page.ts`
- [ ] CSS custom properties (tokens) + base styles in one `<style>` — `src/report/style.ts`
- [ ] First-screen internal-use notice; composition framing text (exported for T16/T17 to place next to author views); header with root, head sha, commit date UTC — `src/report/notices.ts`
- [ ] Unit tests: `</script>` / `<img onerror>` / U+2028 in names and paths round-trip as text; CSP hash matches; no `http`, `//`, `src=` external reference — `test/unit/report/`

## Edge cases

| Case | Behaviour |
|---|---|
| Author name `</script><script>alert(1)</script>` | Escaped in HTML; `\u003c/script\u003e` in JSON |
| Path containing U+2028 | Escaped in the JSON block |
| Inline script changes by one byte | Its CSP hash changes with it (computed, not hard-coded) |
| Commit date | Rendered in UTC with a fixed format, not the system locale (sad §8 Determinism) |

## Definition of Done

- [ ] `escape.test.ts` proves AC-16b escaping in HTML and JSON contexts
- [ ] `page.test.ts` proves the CSP, the first-screen notice and composition framing text (AC-16), root + commit + date header (AC-17b, AC-03 header) and zero external references (AC-01 offline)
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
