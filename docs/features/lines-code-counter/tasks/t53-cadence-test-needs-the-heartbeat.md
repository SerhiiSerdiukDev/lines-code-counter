---
id: T53
title: "Make the cadence test fail when the progress heartbeat is lost"
layer: "tests"
deps: []
blocks: ["T55"]
acs: []
files_hint: ["test/integration/progress/cadence.test.ts"]
owner: "Serhii Serdiuk"
estimate: "S"
source: "review-2026-12-06-2"
findings: ["H-16"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-06-2.md; the review file wins over this snapshot. -->

# T53 — Make the cadence test fail when the progress heartbeat is lost

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-06 second pass (H-16), verdict Fix now.

## Definition of Done

The cadence shim sleeps about 15 s on one git call, so the test fails with the setInterval heartbeat removed and passes with it.

## Findings (verbatim)

### H-16 [stage-2] The cadence test cannot fail if the heartbeat is lost
- **Where:** `test/integration/progress/cadence.test.ts:96`; `src/pipeline/run.ts:91` (heartbeat). **AC:** n/a (spec §6 progress NFR, G-19).
- **Problem:** the shim slows every git call evenly (under 1 s each), so `report()` alone keeps gaps under 10 s. The test passes with the `setInterval` heartbeat removed. The case that needs it, one git step longer than 10 s, is never exercised.
- **Suggested:** have the shim sleep about 15 s on one call (e.g. one `blame`), so the run must rely on the heartbeat.
- **Verdict:** **Fix now**.

— `docs/features/lines-code-counter/_review/review-2026-12-06-2.md, H-16, verbatim`
