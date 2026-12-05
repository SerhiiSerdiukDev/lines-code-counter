---
id: T26
title: "Record an alias override only when the alias list and the mailmap name different people"
layer: "domain"
deps: []
blocks: []
acs: ["AC-15b"]
files_hint: ["src/analysis/identity.ts", "test/unit/analysis/identity.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-05"
findings: ["F-03"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T26 — Record an alias override only when the alias list and the mailmap name different people

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-05 (F-03), verdict Fix now.

## Definition of Done

An override row appears only when the mailmap target belongs to a different alias entry (or none); a unit test where both sources agree shows no override.

## Findings (verbatim)

### F-03 [stage-1] A false alias "override" when the mailmap and the alias list agree
- **Where:** `src/analysis/identity.ts:80` (and the notice at `src/report/tables.ts:81`). **AC:** AC-15b, cli.md §4.2.
- **Problem:** `mapped !== aliasPerson.key` compares against the alias entry's *first* address, not the entry itself. Mailmap `jane@old→jane@corp` with the alias entry `[jane@new, jane@corp, jane@old]` produces a false override row. Reproduced.
- **Suggested:** record an override only when `aliases.get(mapped)?.key !== aliasPerson.key`, and add a unit test where both sources agree.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-03, verbatim`
