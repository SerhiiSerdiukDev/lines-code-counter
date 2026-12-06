---
id: T39
title: "Keep .git/info/attributes and a repository-local core.attributesFile from changing the figures"
layer: "infra"
deps: ["T38"]
blocks: ["T45"]
acs: ["AC-21"]
files_hint: ["src/git/binary.ts", "src/git/run.ts", "test/integration/git/binary.test.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-06"
findings: ["G-06"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T39 — Keep .git/info/attributes and a repository-local core.attributesFile from changing the figures

## Place in the sequence

- **Blocked by:** T38 · **Source:** review 2026-12-06 (G-06), verdict Fix now.

## Definition of Done

With *.ts binary in .git/info/attributes, or in a file named by a local core.attributesFile, the report is byte-identical to the run without them, proven by integration tests.

## Findings (verbatim)

### G-06 [stage-2] `.git/info/attributes` and a repository-local `core.attributesFile` still change the figures
- **Where:** `src/git/binary.ts:53-63` (numstat), `src/git/run.ts:42-58` (`isolatedEnv`). **AC:** AC-21, sad.md §8 Counted entries ("only committed `.gitattributes` affect it"), cli.md §8 "Committed history only". This is adjacent to F-09.
- **Problem:** reproduced on a fixture whose monthly `.ts` totals are `5 7 12 13 9 13 13 14 11`: `*.ts binary` in `.git/info/attributes`, or in a file named by `git config core.attributesFile`, makes every total 0. Personal sources (XDG, HOME) and the system file are already shut out.
- **Suggested:** add `-c core.attributesFile=/dev/null` to the numstat. Run the numstat against a throwaway `GIT_DIR` whose `objects/info/alternates` points at the real object store, so `info/attributes` is never read. Test both sources and assert the report is byte-identical.
- **Verdict:** **Fix now**: neutralise both sources (owner decision).

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-06, verbatim`
