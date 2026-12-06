---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-05"
feature_size: "L"
ticket: ""
---

# 0001 — Build the CLI and the generated report as two surfaces

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `design` pass

## Context

The feature produces two things that run separately. One is the `lcc` command, which reads a local clone and computes the composition. The other is the HTML report, which the team lead opens offline in a browser. The report is not a passive printout. It runs its own script: two charts, each switching between monthly and yearly and between file type and author without regenerating the file. It also groups everything beyond the ten largest series into «others» and marks an incomplete last year (spec AC-08–AC-12). Declaring the target surfaces decides which downstream artifacts exist: screen states, a `ui` task layer, and browser-level test tiers (SAD §4, §5).

## Decision drivers

- Interactive browser behaviour is part of the acceptance criteria: switching views without regenerating (AC-08, AC-12), the yearly value rule and the incomplete-year marker (AC-09, AC-09b), and the top-ten-plus-others rule (AC-11).
- Untrusted repository content must render as plain text in the browser, and the personal-data and composition notices must appear in fixed places (AC-16, AC-16b, spec §6.1).
- The report's form is already fixed by repo ADR-0004: one self-contained HTML file with inlined Chart.js and embedded JSON data, and no build step.

## Considered options

1. **`[cli, web-frontend]`.** The CLI and the report are two C4 containers. The report gets its own screen states, a `ui` task layer, and component and end-to-end-through-the-browser test tiers.
2. **`[cli]` only.** The report is an output artifact of the CLI. Its behaviour is verified through the data written into it, plus a manual open before each release.

## Decision outcome

**Chosen:** option 1, `[cli, web-frontend]`. Half of the product is what the team lead sees and does in the browser. Treating the report as its own surface gives its states and its switching behaviour a place in the screen manifest and the test plan, instead of leaving them to manual checks.

## Consequences

**Positive**
- The report's states have an explicit home in `screens.md`: default views, «others», the incomplete year, the notices, an empty file-type or author list.
- The switching behaviour is covered by browser-level tests, not only by inspecting the embedded data.

**Negative**
- There are more pipeline stages and tasks: `screens` runs, and `tasks` gains a `ui` layer.
- End-to-end-through-the-browser tests need a headless browser as a development dependency, which is heavier than the rest of the toolchain.

**Neutral**
- `screens.md` was never written, so the empty state was settled at review (2026-12-05, F-18): when no sample point has a counted line, a short note replaces both charts and points at the ignore patterns in effect, and the report then inlines no script at all. Every report also carries a `<noscript>` line saying the tables hold the figures.
- The report's UI architecture is not decided here. Repo ADR-0004 fixes it (static file, client-rendered charts from embedded JSON), so it is recorded inline in SAD §4.
- `docs/design-system.md` does not exist, so `screens` works in its code-only (markdown wireframe) mode unless a design canon is set up first.

## Links

- Spec: [[../spec.md]] US-04, US-05, US-07; AC-08–AC-12, AC-16, AC-16b
- SAD: [[../sad.md]] §4, §5
- Related ADR: repo [[../../../adr/0004-emit-one-self-contained-html-with-inlined-chartjs]]
