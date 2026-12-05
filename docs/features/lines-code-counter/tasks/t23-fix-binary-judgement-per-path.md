---
id: T23
title: "Judge binary files at each sample point on their own content, and prove the noise exclusions end to end"
layer: "infra"
deps: []
blocks: []
acs: ["AC-04", "AC-05", "AC-06"]
files_hint: ["src/git/binary.ts", "src/pipeline/run.ts", "src/cli/main.ts", "test/integration/git/snapshot.test.ts", "test/integration/noise/", "test/helpers/fixtures.ts", "test/integration/fidelity/fidelity.test.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
source: "review-2026-12-05"
findings: ["F-01", "F-06"]
status: "done"
step: "COMMIT"
---
<!-- Follow-up task from the review gate. The findings below are copied verbatim from
docs/features/lines-code-counter/_review/review-2026-12-05.md; the review file wins over this snapshot. -->

# T23 — Judge binary files at each sample point on their own content, and prove the noise exclusions end to end

## Place in the sequence

- **Blocked by:** — · **Source:** review 2026-12-05 (F-01, F-06), verdict Fix now.

## Definition of Done

Binary is judged per changed path against the empty tree at the sample point (type changes included); binary→text and symlink→binary steps match naive blame; a built-CLI noise fixture proves default noise, a NUL-byte .ts, a CLI and a config ignore pattern are excluded from both tables and all four views, each pattern is listed with its source and the binary count is shown.

## Findings (verbatim)

### F-01 [stage-1] A file's change between binary and text, or from a symlink, is judged wrong at a sample point
- **Where:** `src/git/binary.ts:26`, `src/pipeline/run.ts:126-130`. **AC:** AC-05, AC-04, the attribution-accuracy NFR in spec §6.
- **Problem:** `diff --numstat <prev> <cur> --diff-filter=AM` marks a pair binary when *either* side is binary. A file that changes from binary to text therefore stays excluded. `--diff-filter=AM` also drops type changes (`T`), so a symlink that becomes a binary file is counted as text. Two reviewers reproduced this on the built CLI: the report disagrees with naive `git blame`. The fidelity fixture has no binary files and no type changes.
- **Suggested:** use prev→cur (`--diff-filter=AMT`) only to find which paths changed. Then judge whether each is binary against the empty tree at `<cur>`, limited to those paths with `--literal-pathspecs`. Add binary→text and symlink→binary steps to the fidelity fixture.
- **Verdict:** **Fix now**: a follow-up task for implement.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-01, verbatim`

### F-06 [stage-1] The end-to-end tests the test plan requires for AC-05 and AC-06 are missing
- **Where:** test-plan.md:51,53; `test/integration/cli.run.test.ts:41`; `test/integration/safety/safety.test.ts:77-79`; `test/unit/pipeline/run.test.ts:51` (fake ports only). **AC:** AC-05, AC-06.
- **Problem:** no built-CLI test uses a valid `--ignore` or a config `ignore`. No test covers the default noise categories, a binary file with a source extension, or the "patterns in effect" and binary-count section. The binary logic only ever runs against fake ports, which is why F-01 got through.
- **Suggested:** add a noise fixture: a lock file, dist/, vendor/, a .png, and a .ts file containing a NUL byte. Run it once with `--ignore '*.snap'` and once with a config `ignore`. Assert the files are absent from both tables and all four views, each pattern is listed with its source, and the binary count is shown.
- **Verdict:** **Fix now**: pair it with F-01.

— `docs/features/lines-code-counter/_review/review-2026-12-05.md, F-06, verbatim`
