---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-05"
feature_size: "L"
ticket: ""
---

# 0003 — Resolve authors per commit from one mailmap-pinned log pass

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `design` pass

## Context

Every surviving line must belong to exactly one author after aliases are merged. Two sources merge aliases: the analysed repository's own `.mailmap`, and the team lead's alias list in their configuration file. When the two disagree about an address, the alias list wins and the report notes the override (AC-13, AC-14, AC-15b). On git 2.54, `git blame --porcelain` prints authors with the mailmap already applied, including uncommitted edits to the working-folder `.mailmap`, and setting `mailmap.file` does not turn that off. Blame's author fields therefore cannot support the alias-list override, and they would let uncommitted state into a report that must describe committed history only (AC-21). Lines have to be tied to authors some other way.

## Decision drivers

- Alias-list precedence over the mailmap, with the override reported (AC-15b), and alias conflicts detected before analysis (AC-15).
- Committed history only, and the same clone gives the same report on any machine (AC-21, spec §1 attribution mode, attribution-accuracy NFR with a hostile personal configuration).
- The tool never re-implements git (repo hard rule), so mailmap semantics must come from `git` itself.
- Author identity is the lower-cased email address after the mailmap and alias list are applied. The shown name comes from the alias list, else the mailmap, else the address's most recent commit (spec §1).

## Considered options

1. **One log pass gives the raw and the mapped identity.** Blame contributes only "commit SHA → line count" per file. One streamed `git log` over every commit reachable from the checked-out commit (all parents, not only the first) emits, per commit, the raw author address and name, the mailmap-applied address and name, and the commit time. The mailmap is pinned to the checked-out commit's `.mailmap` by running that pass with an empty temporary work tree and `mailmap.blob=<checked-out commit>:.mailmap`.
2. **A log pass for raw addresses, plus a check-mailmap batch.** The same per-commit key, but `git log` emits only raw identities, and each distinct address is mapped by one batched `git check-mailmap --stdin` call under the same pinning.

## Decision outcome

**Chosen:** option 1. One process gives everything the analysis needs to resolve identities, apply the alias list and pick display names. It avoids a second protocol, and its behaviour was verified on git 2.54 (raw versus mapped fields, and pinning against a dirty `.mailmap`).

The resolution rule applied by `src/analysis` (pure):

- If the raw address is in the alias list, the alias list's person is used. When the mailmap mapped that address elsewhere, an override is recorded and shown in the report (AC-15b).
- Otherwise, if the mapped address is in the alias list, the alias list's person is used.
- Otherwise the mapped identity is used.
- The author key is the resulting lower-cased email. The display name is the alias list's name, else the mailmap's name, else the name on that key's most recent commit.

## Consequences

**Positive**
- The alias list sees raw addresses, so it can override the mailmap exactly as the spec requires, and the report can name every override.
- Uncommitted `.mailmap` edits cannot change the figures.
- Blame output is smaller (`--porcelain`, not `--line-porcelain`), and the only per-line work is counting lines per commit.

**Negative**
- A commit → identity table lives in memory for the whole run. For hundreds of thousands of commits this is estimated at tens of MB.
- The pinning trick (empty work tree plus `mailmap.blob`) relies on git's mailmap lookup order. It must be covered by an integration test with a dirty `.mailmap`, and re-checked against the minimum supported git version.

**Neutral**
- A repository's own `mailmap.file` setting in its local configuration still applies, because the analysed repository's own settings take part (spec §1).

## Links

- Spec: [[../spec.md]] US-06; AC-13, AC-14, AC-15, AC-15b, AC-21; §1 (author identity, attribution mode)
- SAD: [[../sad.md]] §4, §8
- Related ADR: [[0002-re-blame-only-paths-touched-since-the-previous-sample-point]]
