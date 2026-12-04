---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-04"
feature_size: "n/a (foundation)"
ticket: ""
---

# 0001 — Use TypeScript on Node.js 24 LTS for the CLI

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `survey` foundation session

## Context

lines-code-counter is a new local CLI. It reads a git repository's history, attributes surviving lines with blame, and writes one static HTML report with tables and charts (`docs/idea-brief.md` §7). The language and runtime have to be chosen before any code exists, and changing them later means a rewrite.

## Decision drivers

- The most expensive work is the `git blame` runs, not the host language's own computation (idea brief §6.1). The orchestration language mainly needs cheap process spawning and concurrency.
- The output is HTML + JS (Chart.js). Using one language for the tool and the report's chart code lowers the cost of context switching.
- The operator machine already has Node 24 and git, so nothing extra needs installing.
- The owner wants a tool they can easily adapt (idea brief §4).

## Considered options

1. **TypeScript on Node 24 LTS**: strict TS, ESM, npm. The tool runs `git` through `child_process`.
2. **Go**: a single static binary with built-in concurrency and `html/template` + `go:embed`. The toolchain is not installed yet.

## Decision outcome

**Chosen:** TypeScript on Node 24 LTS. Any speed gain from Go would be small next to git blame cost. TypeScript shares a language with the report's JS and runs on what is already installed.

## Consequences

**Positive**
- No new toolchain to install. Contributors can use `npm ci && npm test`.
- The report's chart config and the tool's types live in one language.
- Mature tooling: vitest, eslint + typescript-eslint, `tsc`.

**Negative**
- Distribution needs Node on the target machine (no single binary).
- A build step (`tsc`) and a `node_modules` tree are needed for development.

**Neutral**
- If parsing blame output in Node becomes the bottleneck, it can move into a worker thread or native code. Switching languages would be a rewrite.

## Links

- Idea brief: [[../idea-brief.md]] §7
- Architecture map: [[../architecture-map.md]] §Stack
- Related ADR: [[0002-structure-as-pipeline-with-ports-and-adapters]], [[0003-read-git-via-system-cli-no-datastore]]
