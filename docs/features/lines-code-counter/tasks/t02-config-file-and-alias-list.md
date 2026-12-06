---
id: T2
title: "Parse and shape-validate the JSON configuration file and reject alias-list conflicts"
layer: "domain"
deps: ["T1"]
blocks: ["T13"]
acs: ["AC-15", "AC-22"]
files_hint: ["src/config/configFile.ts", "src/config/aliases.ts", "test/unit/config/configFile.test.ts", "test/unit/config/aliases.test.ts"]
owner: "Serhii Serdiuk"
estimate: "M"
context_budget: "M"
status: "done"
step: "COMMIT"
---
<!-- Self-contained task. Every inlined chunk ends with a provenance signature
`<file> §<section>, <identifier>, verbatim|abridged`. An inline is a snapshot taken at breakdown
time (2026-12-05); the source always wins.

To the executing agent: work from what is inlined here. If a slice is insufficient, ambiguous, or
contradicts the code in front of you, open the named file for the full text and follow that. Do not
invent the missing part. -->

# T2 — Parse and shape-validate the JSON configuration file and reject alias-list conflicts

## Place in the sequence

- **Blocked by:** T1 — Register every CLI error code with its exit number, the shared valu… · **Blocks:** T13 — Declare the pipeline ports and run the fail-closed preflight in the… · **Wave:** 2, after its deepest dependency (T1, wave 1).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** one person's several names and email addresses counted as one author
> **So that** one person's code is not split across several rows
>
> — `spec.md §4, US-06, verbatim` · full text: [spec.md](../spec.md)

> **As a** team lead
> **I want** the tool to stop with a plain explanation when the path, the clone, my options or my environment are not usable
> **So that** I can fix the cause instead of getting a wrong or partial report
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

Turns the team lead's configuration bytes into a typed `{ ignore, aliases }` value, or one precise `CONFIG_INVALID` / `ALIAS_CONFLICT` stop.

## Inlined context

> - The team lead's own ignore patterns and alias list live in one configuration file whose path the team lead passes on the command line; extra ignore patterns can also be given directly on the command line. The tool never looks for a configuration file on its own, not in the analysed repository and not in the team lead's home folder (owner decision 2026-12-05, clarify; file format is a design decision).
>
> — `spec.md §1, configuration-file decision, verbatim` · full text: [spec.md](../spec.md)

> **Chosen:** option 1. It needs no dependency, parse errors carry a position, and strings are always explicit. With YAML, an unquoted `*.snap` is an alias reference and `!vendor` is a tag, so exactly the strings this file holds would be misparsed or rejected by the format itself.
>
> — `adr/0007 §Decision outcome, ADR-0007, verbatim` · full text: [adr/0007](../adr/0007-use-a-json-configuration-file.md)

> Dependencies point inward. `analysis` and `config` import only `shared`. `pipeline` imports `analysis`, `config` and `shared`, and declares the ports that `git` and `report` satisfy structurally. Only `cli` imports adapters.
>
> — `sad.md §5, dependency direction, abridged` · full text: [sad.md](../sad.md)

> Preflight runs before any history is read, cheapest first: arguments → configuration file → ignore patterns and alias list → …
>
> — `sad.md §8, Fail-closed order (slice), abridged` · full text: [sad.md](../sad.md)

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

> | Artifact | Direction | Format | Owner of the shape | Lifetime |
> |---|---|---|---|---|
> | Configuration file | read when its path is passed | JSON ([ADR-0007](./adr/0007-use-a-json-configuration-file.md)): ignore patterns and alias list | `src/config`; the field-level contract is fixed by `api` (`contracts/cli.md`) | the team lead's file |
>
> — `data-model.md §At-rest data, Configuration file, abridged` · full text: [data-model.md](../data-model.md)

## API contract

> One UTF-8 JSON file, passed with `--config` (ADR-0007). A leading byte-order mark is ignored.
> Comments and trailing commas are not valid JSON and are rejected.
>
> ### 4.1 Shape
>
> ```json
> {
>   "ignore": ["*.snap", "fixtures/"],
>   "aliases": [
>     { "name": "Test User", "emails": ["test.user@example.test", "tu@old-domain.example.test"] }
>   ]
> }
> ```
>
> | Path | Type | Required | Rules | Error |
> |---|---|---|---|---|
> | (root) | object | yes | Only the keys `ignore` and `aliases` are allowed. An unknown key is an error that names the key. `{}` is valid. | `CONFIG_INVALID` |
> | `ignore` | array of strings | no | Each string is one pattern, checked by §4.3. | `CONFIG_INVALID` (wrong type) · `IGNORE_PATTERN_INVALID` (bad pattern) |
> | `aliases` | array of objects | no | One object = one person. | `CONFIG_INVALID` |
> | `aliases[i].name` | string | yes | Non-empty after trimming. The report shows this name for the person (AC-14, AC-15b). | `CONFIG_INVALID` |
> | `aliases[i].emails` | array of strings | yes | At least 1 address. Each is non-empty, has no whitespace and contains `@`. Addresses are compared lower-cased. The **first** address is the one the report shows next to the name. | `CONFIG_INVALID` |
> | `aliases[i].<other>` | — | — | An unknown key is an error. | `CONFIG_INVALID` |
>
> — `contracts/cli.md §4, 4 + 4.1 Shape, verbatim` · full text: [cli.md](../contracts/cli.md)

> - With no alias list, the analysed repository's own `.mailmap` still merges addresses. It is read as
>   of the checked-out commit, and the team lead configures nothing for it (AC-13; ADR-0003). The alias
>   list is applied on top of it.
> - Each person's author key is the lower-cased **first** address of the entry. Every listed address,
>   after the repository's mailmap is applied, counts for that person (AC-14; ADR-0003).
> - When an address that the repository's `.mailmap` assigns to one person is listed for a different
>   person here, **the alias list wins**. The report then lists the override: the address, the person the
>   mailmap named and the person the alias list names (AC-15b).
> - Listing the same address (compared lower-cased) in two entries is an `ALIAS_CONFLICT` (AC-15). This
>   holds even when the two entries have the same `name`. Listing it twice in one entry is harmless.
>
> — `contracts/cli.md §4.2, Alias semantics, verbatim` · full text: [cli.md](../contracts/cli.md)

> | Exit | `ErrorCode` (repo form) | Neutral id | Raised when | Message template (after `lcc: `) | AC / flow |
> |---|---|---|---|---|---|
> | 3 | `CONFIG_INVALID` | `config.invalid` | The `--config` file is missing, unreadable, not valid JSON, or does not match §4.1 | `configuration file <path>: <problem>`. `<problem>` is one of `not found`, `cannot be read (<os reason>)`, `is not valid JSON (<parser message>)`, `<field path>: <what is wrong>` (e.g. `aliases[2].emails: expected a non-empty list of email addresses`), `unknown key "<key>"` | AC-22, US-08 flow |
> | 5 | `ALIAS_CONFLICT` | `config.alias_conflict` | One address appears in two alias entries | `alias list in <path> maps <email> to two people: <name A> (aliases[<i>]) and <name B> (aliases[<j>])` | AC-15, US-08 flow |
>
> — `contracts/cli.md §6, CONFIG_INVALID, ALIAS_CONFLICT, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-15 — error

> **Given** an alias list that maps the same email address to two different people
> **When** the team lead runs the tool
> **Then** the tool stops before analysing anything, names the conflicting address and both people it was mapped to, and writes no report
>
> — `spec.md §5, AC-15, verbatim` · full text: [spec.md](../spec.md)

### AC-22 — error

> **Given** a team lead who passes a configuration file that does not exist, cannot be read, or cannot be understood
> **When** the team lead runs the tool
> **Then** the tool stops before analysing anything, names the file and what is wrong with it, and writes no report
>
> — `spec.md §5, AC-22, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `parseConfigFile(path: string, text: string): ConfigFile` — strip a leading BOM, `JSON.parse` (message carries the parser position), then shape-check every §4.1 row with the field path in the error — `src/config/configFile.ts`
- [ ] `ignore` is only type-checked here (array of strings); pattern *validity* belongs to T3
- [ ] `checkAliasConflicts(path, aliases)` — lower-case each address; same address in two entries → `ALIAS_CONFLICT` naming the address, both names and both indexes; twice in one entry is fine — `src/config/aliases.ts`
- [ ] Build the alias lookup the analysis needs: `Map<lowerEmail, { key: lowerFirstEmail, name, entryIndex }>` — `src/config/aliases.ts`
- [ ] All echoed values (path, key, email, name) go through `quoteForTerminal` (T1)
- [ ] Unit tests on literal strings for each error row and for `{}` — `test/unit/config/`

## Edge cases

| Case | Behaviour |
|---|---|
| `{}` | Valid: no patterns, no aliases |
| Comments or trailing commas | `CONFIG_INVALID` … `is not valid JSON (<parser message>)` |
| Unknown root key `"aliasses"` | `CONFIG_INVALID` … `unknown key "aliasses"` |
| `aliases[2].emails: []` | `CONFIG_INVALID` … `aliases[2].emails: expected a non-empty list of email addresses` |
| Email with whitespace or no `@` | `CONFIG_INVALID` naming `aliases[i].emails[j]` |
| `A@x.test` in entry 0 and `a@x.test` in entry 3, same `name` | `ALIAS_CONFLICT` (exit 5) — same name does not exempt it |
| File not found / unreadable | Not here: reading bytes is the CLI's job (T4); this task only parses text |

## Definition of Done

- [ ] `test/unit/config/configFile.test.ts` covers every §4.1 rule and the `{}` / BOM / bad-JSON cases with exact messages
- [ ] `test/unit/config/aliases.test.ts` proves AC-15: conflicting address → `ALIAS_CONFLICT` naming address, both people and indexes
- [ ] `src/config` imports only `src/shared`
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
