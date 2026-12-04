---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-04"
feature_size: "n/a (foundation)"
ticket: ""
---

# 0004 — Emit one self-contained HTML file with Chart.js inlined

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `survey` foundation session

## Context

The result must be an HTML page with tables, a line chart and a stacked-column chart, at monthly and yearly granularity (idea brief §1, §7). It is opened locally, and publishing or hosting is out of scope (idea brief §5).

## Decision drivers

- One file that opens anywhere, even offline, and can be attached or shared as is.
- Line and stacked-column charts are required. Chart.js supports both (`type: 'line'`; `type: 'bar'` with `scales.x.stacked` and `scales.y.stacked`), and its UMD build runs from a plain `<script>` tag with no bundler.
- Keep the report free of a frontend build step.

## Considered options

1. **One HTML file with the Chart.js UMD build and data JSON inlined.**
2. **HTML that loads Chart.js from a CDN**: a smaller file, but needs network access and breaks offline.
3. **Server-side SVG charts generated in TS**: no JS in the report, but charts would have to be hand-built and lose tooltips.

## Decision outcome

**Chosen:** one self-contained HTML file with Chart.js inlined. It meets the offline, single-file requirement and needs no report build, and Chart.js covers both required chart types.

## Consequences

**Positive**
- Opens offline and is a portable single artifact.
- There is one chart library, so new charts reuse the same config builder.

**Negative**
- Each report carries the Chart.js bundle (on the order of 200 KB).
- Large embedded datasets increase file size, so how many series to show (for example, top-N authors) is decided in design.

**Neutral**
- Chart.js is an npm dependency, and its UMD file is read from `node_modules` at render time.

## Links

- Idea brief: [[../idea-brief.md]] §1, §7
- Architecture map: [[../architecture-map.md]] §Frontend / UI foundation
- Related ADR: [[0002-structure-as-pipeline-with-ports-and-adapters]]
