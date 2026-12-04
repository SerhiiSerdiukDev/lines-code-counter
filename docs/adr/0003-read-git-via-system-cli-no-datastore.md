---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-04"
feature_size: "n/a (foundation)"
ticket: ""
---

# 0003 — Read repositories through the system git CLI and keep no datastore

- **Status:** Accepted
- **Date:** 2026-12-04
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `survey` foundation session

## Context

The tool needs commit history, file lists at historical revisions, and blame for each line. The input is a GitHub repository, and private repositories are reached through the operator's own local git access (idea brief §5). There is nothing to persist beyond the report itself.

## Decision drivers

- Private repos must work with the operator's existing credentials, with no tokens handled by the tool (idea brief §5).
- Blame performance on large, 5–6-year histories is the top risk (idea brief §6.1). Native `git blame` is the fastest and most correct implementation available.
- The tool is local and read-only, with no server or hosting (idea brief §5).

## Considered options

1. **System `git` CLI via `child_process`**: `rev-list --first-parent`, `ls-tree -r`, `blame --line-porcelain <rev> -- <path>`. No datastore.
2. **A JS git library** (an isomorphic-git style implementation). No external binary is needed, but its blame is slow or limited on large histories.
3. **The GitHub REST/GraphQL API**: needs tokens, rate limits, and has no full blame-at-revision.

## Decision outcome

**Chosen:** the system git CLI, with no datastore. It reuses the operator's credentials, gives native blame speed and correct rename handling, and needs no hosted dependency. The only persistent output is the report file.

## Consequences

**Positive**
- Auth is not the tool's concern. Whatever `git` can read, the tool can read.
- No database, migrations or schema (`migration_tool: ""` in the architecture map).

**Negative**
- Depends on `git` being on PATH and on parsing its porcelain output formats.
- Each blame is a process spawn, so concurrency has to be bounded.

**Neutral**
- A blame-result cache, for example on disk keyed by `(commit SHA, path)` or blob SHA, can be added later in design. It would be a cache, not a datastore, and would not change this decision.

## Links

- Idea brief: [[../idea-brief.md]] §5, §6
- Architecture map: [[../architecture-map.md]] §Datastores, §Constraints
- Related ADR: [[0001-use-typescript-on-node-24]]
