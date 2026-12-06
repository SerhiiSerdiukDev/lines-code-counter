---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-06"
feature_size: "L"
ticket: ""
---

# 0002 — Re-blame only paths touched since the previous sample point

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `design` pass

## Context

The over-time charts need the composition at one sample point per month along the first-parent history. On a 5–6-year repository that is about 60–72 points. Composition at a point means blaming every counted file at that commit, and `git blame` is one child process per file. Blaming every file at every point costs files × points processes, which is the main performance risk of the idea (idea brief §6.1). The size of the target repository is not yet measured (spec §8, SAD §11). Reusing results across runs is a lever reserved for roadmap step 6 (spec §1), and repo ADR-0003 rules out a datastore unless a feature decides otherwise.

## Decision drivers

- Attribution accuracy NFR: per-file line counts must equal plain `git blame` for that file and commit, a 100% match (spec §6).
- Consistency-of-totals NFR: the three totals must be equal at every sample point (spec §6).
- Progress feedback NFR: a progress line at least every 10 s on runs longer than 10 s (spec §6). Fewer, cheaper steps make that easy to meet.
- Feasibility on a large, long-lived repository (SAD §1 quality goal 3). The runtime target is still open (spec §8).
- No persistence between runs in this version (spec §1, repo ADR-0003).

## Considered options

1. **Re-blame only touched paths, in memory.** Walk the sample points oldest to newest. For each consecutive pair, one `git` query lists the paths changed by first-parent commits in between (merge commits diffed against their first parent). Paths that are newly counted, or are in that list, are blamed again. Every other counted path carries its per-commit line counts over from the previous point.
2. **Blame every counted file at every sample point.** No state between points.

## Decision outcome

**Chosen:** option 1. It produces exactly the same per-file counts as option 2. Consider a path that no first-parent commit touched between two points, where any merge in that range had no net change to it against its first parent. Blame at the later point walks back into the earlier point with identical content, so it attributes every line identically. The blame work drops from files × points to roughly files at the first point plus files changed per month.

The rule, stated for the implementation:

- The first sample point blames every counted path.
- At each later point, a path is blamed again when it is counted at this point and it was not counted at the previous point, it is in the touched set for the interval, or its blob differs from the previous point's. Otherwise its counts are carried over. (Amended 2026-12-06: the blob comparison is a safety net for a name the touched list could miss, such as one starting with a newline or a byte-order mark; it re-blames only paths whose content really changed, so the figures stay exact and the cost barely moves. Review 2026-12-06 G-01, review 2026-12-06-2 H-13.)
- A path that leaves the counted set is dropped from the carried state.
- Per path, the carried state is a map from commit SHA to line count, not per-line data.

## Consequences

**Positive**
- The cost scales with how much the history changes, not with its length times its size. This is the cheapest exact option and needs no cache on disk.
- Each step is small and countable, so progress reporting is natural (counted paths blamed so far against paths to blame).

**Negative**
- The pipeline carries state from one sample point to the next. The carried per-path counts take memory: paths × distinct commits per path, which for tens of thousands of files is estimated at tens of MB.
- Correctness rests on an argument about blame's traversal, not on a direct call. It needs a dedicated integration test that compares the incremental result with naive per-point blame on a fixture containing merges, renames, a delete-and-re-add and a revert.

**Neutral**
- A cache across runs (roadmap step 6) can be added later. It would key on (path, sample-point commit) and slot in where the carried state is kept, without changing the git adapter's contract.
- If the recon pass shows the target repository is small, option 1's extra complexity buys little. It is still kept, because the rule is local to the pipeline module.

## Links

- Spec: [[../spec.md]] US-04, US-05; AC-04, AC-08, AC-10; §6 NFR (attribution accuracy, consistency of totals, progress feedback); §8
- SAD: [[../sad.md]] §4, §6, §11
- Related ADR: [[0003-resolve-authors-per-commit-from-one-mailmap-pinned-log-pass]] (supplies the commit → author table the carried counts are resolved through)
