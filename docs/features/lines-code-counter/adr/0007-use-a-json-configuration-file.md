---
status: Accepted
owner: "Serhii Serdiuk"
reviewers: []
updated_at: "2026-12-05"
feature_size: "L"
ticket: ""
---

# 0007 — Use a JSON configuration file

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Serhii Serdiuk (owner), with Claude during the `design` pass

## Context

The team lead's own ignore patterns and alias list live in one configuration file. Its path is passed on the command line, and the tool never looks for it on its own. The spec leaves the file format to design (spec §1). The team lead writes this file by hand and keeps it between runs, so the format is a user-facing contract: changing it later breaks files people already have. A file that is missing, unreadable or cannot be understood must stop the run before analysis, naming the file and the problem (AC-22).

## Decision drivers

- AC-22: a parse or shape error must name the file and say what is wrong.
- Ignore patterns such as `*.snap`, `dist/` or a stray `!vendor` are the main content. The format must carry them as literal strings, so that a mistyped pattern reaches the pattern validator (AC-07) instead of being misread by the format.
- Minimal runtime dependencies on a Node 24 CLI (repo ADR-0001).

## Considered options

1. **JSON,** read with the built-in `JSON.parse` and validated by hand in `src/config`. The shape is `{ "ignore": ["*.snap"], "aliases": [{ "name": "Jane Doe", "emails": ["jane@a.example", "jd@b.example"] }] }`. Unknown keys are an error, and every error names the field.
2. **YAML,** read with a YAML library.

## Decision outcome

**Chosen:** option 1. It needs no dependency, parse errors carry a position, and strings are always explicit. With YAML, an unquoted `*.snap` is an alias reference and `!vendor` is a tag, so exactly the strings this file holds would be misparsed or rejected by the format itself.

## Consequences

**Positive**
- There is no extra dependency, and the parser's errors and the field-level validation produce precise AC-22 messages.
- What is written is what the pattern validator sees, so AC-07 rejections are about the pattern, not the file format.

**Negative**
- There are no comments, so a team lead cannot note why an alias exists inside the file. Trailing commas are an error.

**Neutral**
- The exact schema (key names, the shape of alias entries, whether `name` is required) is fixed by the `api` stage in `contracts/cli.md`, together with the command's flags and exit codes.

## Links

- Spec: [[../spec.md]] US-03, US-06; AC-06, AC-14, AC-15, AC-22; §1 (configuration file)
- SAD: [[../sad.md]] §5, §8
- Related ADR: [[0004-match-ignore-patterns-in-process-with-the-ignore-library]]
