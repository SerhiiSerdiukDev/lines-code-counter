---
id: T35
title: "Re-blame changed files whose names start with a newline or a byte-order mark"
layer: "infra"
deps: []
blocks: ["T36", "T45"]
acs: ["AC-04"]
files_hint: ["src/git/touched.ts", "src/git/run.ts", "src/pipeline/run.ts", "test/helpers/fixtures.ts", "test/integration/fidelity/fidelity.test.ts", "test/unit/pipeline/run.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06"
findings: ["G-01"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06.md; the review file wins over this snapshot. -->

# T35 — Re-blame changed files whose names start with a newline or a byte-order mark

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-06 (G-01), verdict Fix now.

## Definition of Done

A file named "\nnl.ts" or "\ufeffbom.ts" edited by a second author at a later sample point is re-blamed; the fidelity fixture holds both names and lcc's figures equal git blame's; a path is also re-blamed when its blob differs from the previous sample point.

## Findings (verbatim)

### G-01 [stage-1] A changed file whose name starts with a newline or U+FEFF is never re-blamed: stale figures
- **Where:** `src/git/touched.ts:29` (`record.replace(/^\n+/, '')`), `src/git/run.ts:116` (strict decoder without `ignoreBOM`), `src/pipeline/run.ts:169`. **AC:** AC-04, the attribution-accuracy NFR in spec §6.
- **Problem:** the touched name stops matching the `listTree` name, so the path carries over from the previous sample point. Reproduced: `"\nnl.ts"` edited by a second author in 2030-02 gives lcc total 3 (`a@x 3`), while `git blame` gives 5 (a 3, b 2). `"﻿bom.ts"` behaves the same way. `git log -z --format= --name-only` never emits a leading newline, so the strip is not needed.
- **Suggested:** drop the strip, decode with `{ fatal: true, ignoreBOM: true }`, and also re-blame when `blobs.get(path) !== prevBlobs.get(path)`. Add both names, edited across two sample points, to the fidelity fixture.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06.md, G-01, verbatim`
