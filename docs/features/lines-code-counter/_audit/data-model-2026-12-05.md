---
stage: data-model
slug: lines-code-counter
date: "2026-12-05"
mode: greenfield
feature_size: "L"
route: full
---

# Data-model audit — lines-code-counter (2026-12-05)

## Outcome

**No schema change. Zero staged migrations.** The repo has no datastore ([repo ADR-0003](../../../adr/0003-read-git-via-system-cli-no-datastore.md)).
`docs/architecture-map.md` sets `migration_tool: ""` and says «Migrations: N/A», and `sad.md` §2, §6 and §8
confirm that the only persist step is the report file. `data-model.md` was written in its minimal form.
It records the at-rest artifacts and the conceptual in-memory domain model, with no DDL.

## Staged migrations

None. `docs/features/lines-code-counter/migrations/` was not created, and nothing was written into a live `migrations/` tree
(the repo has none).

## Promote-time convention hint

N/A. There is no migration tool or naming convention (`migration_tool: ""`), so `implement` has nothing to promote.

## Convention sources read

- `docs/architecture-map.md`: frontmatter `migration_tool: ""`, §Conventions (Persistence, Migrations, IDs), §Datastores
- `sad.md`: §2 constraint («no datastore and no migrations»), §4, §5 (report model), §6 sequence flags, §8 (Identity, Time, Counted entries, Temporary files)
- Accepted ADRs: repo ADR-0003 (no datastore), feature ADR-0002/0003/0006/0007

## Convention deviations

None. The architecture and the repo agree: no datastore and no migrations folder.

## Drift detection

Run. The domain layer (`src/analysis`, `src/config`, `src/shared`) is still the scaffold stub (`export {}`,
plus `AppError` with only the `USAGE` code). With no columns to compare against, no field↔column drift is possible.
**No findings; no `_drift/` written.**

## Breaking-change decompositions

None.

## Self-check (4 mandatory)

| Check | Result |
|---|---|
| Naming matches the repo convention | PASS (vacuous: no DDL; the in-memory field names follow the `sad.md` §5 shared types `CommitSha` / `RelPath` / `AuthorKey`) |
| Down reversibility | PASS (vacuous: no `.up.sql`) |
| FK indexes | PASS (vacuous: no `REFERENCES`) |
| Convention adherence | PASS: no datastore imposed, consistent with repo ADR-0003 |
| `erDiagram` validity | PASS (structural lint; `mmdc` not installed) |

## TBD

None.

## Notes for downstream

- The configuration-file JSON fields and the report's embedded JSON model are **contracts**, not schema. They belong to `api` (`contracts/cli.md`) and ADR-0006/0007, not to migrations.
- A future cross-run blame cache (roadmap step 6) would be a cache under repo ADR-0003, not a datastore. If one is designed, re-run `data-model` for that feature.

Next stage: `/sdd:api lines-code-counter`.
