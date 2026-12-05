---
id: T10
title: "Build the isolated git process runner and the preflight probes for git and the repository"
layer: "infra"
deps: ["T1"]
blocks: ["T11", "T12", "T19"]
acs: ["AC-17", "AC-17b", "AC-18", "AC-19", "AC-20"]
files_hint: ["src/git/run.ts", "src/git/pool.ts", "src/git/version.ts", "src/git/repo.ts", "test/integration/git/repo.test.ts", "test/integration/git/run.test.ts"]
owner: "Serhii Serdiuk"
estimate: "L"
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

# T10 — Build the isolated git process runner and the preflight probes for git and the repository

## Place in the sequence

- **Blocked by:** T1 — Register every CLI error code with its exit number, the shared valu… · **Blocks:** T11 — Read the first-parent timeline, the mailmap-pinned identity pass an…, T12 — List tree entries, detect binary and LFS-pointer files, and stream …, T19 — Wire main.ts: adapters, preflight, run, progress printing, result l… · **Wave:** 2, after its deepest dependency (T1, wave 1).
- **Lane:** own lane.

## Why (user story)

> **As a** team lead
> **I want** the tool to stop with a plain explanation when the path, the clone, my options or my environment are not usable
> **So that** I can fix the cause instead of getting a wrong or partial report
>
> — `spec.md §4, US-08, verbatim` · full text: [spec.md](../spec.md)

The read-only, settings-isolated way every git call is made, plus the checks that stop a run on a missing/old git or an unusable clone.

## Inlined context

> - **Read-only to the analysed repo.** No checkout, no worktree changes, no writes into it. Use
>   `git ls-tree <rev>` and `git blame <rev> -- <path>` instead of checking revisions out.
> - **Requires `git` on PATH**; never bundle or re-implement git. Missing git → `AppError`.
>
> — `CLAUDE.md §Hard rules, read-only + git on PATH, verbatim` · full text: [CLAUDE.md](../../../../CLAUDE.md)

> - The system `git` binary must be on PATH. The tool never bundles or re-implements git. The minimum git version is fixed when the git adapter's flags are chosen, and the preflight checks it. Development currently runs on git 2.54.
>
> — `sad.md §2, minimum git version, verbatim` · full text: [sad.md](../sad.md)

> | Concept | Convention | Where defined |
> |---|---|---|
> | Git process isolation | Argument arrays only, never a shell. The environment switches off the team lead's global and system configuration (`GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, as in `test/helpers/tempRepo.ts`), turns optional locks off, disables lazy fetching (a second guard after the partial-clone refusal), and passes `-c core.fsmonitor=false`. Only read-only plumbing runs (repository probes, rev-list, log, ls-tree, diff with `--no-textconv --no-ext-diff`, blame, cat-file); nothing that runs hooks. The repository's own local configuration still applies (spec §1) | `src/git` |
> | Concurrency | One bounded pool of `git blame` child processes. The default size is the number of available CPUs, overridable by a flag the `api` stage names. Blame output is streamed and reduced to commit → line count as it arrives | `src/git`, `src/pipeline` |
>
> — `sad.md §8, Git process isolation, Concurrency, abridged` · full text: [sad.md](../sad.md)

> - Child processes are spawned with `execFile`/`spawn` and an argument array, never a shell string. `blame` output is streamed and blame runs with bounded concurrency.
>
> — `sad.md §2, child processes, verbatim` · full text: [sad.md](../sad.md)

**Minimum git version:** fix it here for the *whole* adapter (T11/T12 use `--attr-source`, `mailmap.blob`, `--diff-merges=first-parent`, lazy-fetch off). Check each flag's introduction in git's release notes — do not guess — and record it as `MIN_GIT_VERSION` in `src/git/version.ts`.

Barrels: do **not** edit `src/<module>/index.ts` — import from the file directly; T19 re-exports. This keeps parallel tasks in one module out of each other's lane.

**Fallback:** insufficient or contradicted by the code → read the named file in full
([spec.md](../spec.md) · [sad.md](../sad.md) · [data-model.md](../data-model.md) ·
[contracts/cli.md](../contracts/cli.md) · [adr/](../adr/)) and follow it. Do not guess.

## Data delta

No DB changes.

## API contract

> | Exit | `ErrorCode` (repo form) | Neutral id | Raised when | Message template (after `lcc: `) | AC / flow |
> |---|---|---|---|---|---|
> | 6 | `GIT_MISSING` | `git.missing` | `git` is not found on `PATH`, or cannot be started | `git was not found on PATH; install git and make sure the git command is reachable` | AC-20, US-08 flow |
> | 7 | `GIT_TOO_OLD` | `git.too_old` | `git --version` is below the supported minimum. The minimum is fixed at implement with the git adapter's flags (sad.md §2, §11). | `git <found> is too old; lcc needs git <minimum> or newer` | sad.md §8, US-08 flow |
> | 8 | `NOT_A_CLONE` | `repo.not_a_clone` | `<repo>` does not exist, is not inside a git repository, is a bare repository, or the repository has no commits | `<path> is not an analysable clone: <reason>`. `<reason>` is one of `the folder does not exist`, `it is not inside a git repository`, `it is a bare repository with no checked-out files`, `the repository has no commits` | AC-17, US-08 flow |
> | 9 | `INCOMPLETE_CLONE` | `repo.incomplete_clone` | The clone is shallow or partial | `<root> is a <shallow\|partial> clone; lcc needs the complete history and file contents locally. <how to complete>`. `<how to complete>` for shallow: `Complete it with "git fetch --unshallow", then run lcc again.` For partial: `Clone the repository again without --filter, then run lcc again.` lcc never runs these itself. | AC-18, US-08 flow |
> | 11 | `PERMISSION_DENIED` | `fs.permission_denied` | The clone cannot be read, or the output folder cannot be written (no permission, or it does not exist), with the team lead's own permissions | `cannot <read\|write> <path>: <reason>` | AC-19, US-08 flow |
>
> — `contracts/cli.md §6, GIT_MISSING … PERMISSION_DENIED, abridged` · full text: [cli.md](../contracts/cli.md)

> | # | Check | Error code |
> |---|---|---|
> | 5 | `git` reachable | `GIT_MISSING` |
> | 6 | `git` version ≥ minimum | `GIT_TOO_OLD` |
> | 7 | `<repo>` exists, is readable and resolves to a non-bare repository root with commits | `NOT_A_CLONE` · `PERMISSION_DENIED` |
> | 8 | Clone is neither shallow nor partial | `INCOMPLETE_CLONE` |
>
> — `contracts/cli.md §7, preflight rows 5–8, abridged` · full text: [cli.md](../contracts/cli.md)

## Acceptance criteria

### AC-17 — error

> **Given** a team lead who points the tool at a folder that is not a repository clone, at a clone with no commits, or at a repository with no checked-out files (a bare repository)
> **When** the team lead runs the tool
> **Then** the tool stops, says that the folder is not an analysable clone and why, and writes no report
>
> — `spec.md §5, AC-17, verbatim` · full text: [spec.md](../spec.md)

### AC-17b — happy path

> **Given** a team lead who points the tool at a subfolder of a clone, or at a linked working copy of a clone
> **When** the team lead runs the tool
> **Then** the tool analyses the whole repository that folder belongs to, and the report states which repository root it analysed
>
> — `spec.md §5, AC-17b, verbatim` · full text: [spec.md](../spec.md)

### AC-18 — domain invariant

> **Given** a clone whose history has been cut short (a shallow clone), or whose file contents were only partly downloaded (a partial clone), so that analysing it would need the network
> **When** the team lead runs the tool
> **Then** the tool stops before analysing, explains that the analysis needs the complete history and file contents locally and how to complete the clone, and writes no report, rather than producing charts that silently start late
>
> — `spec.md §5, AC-18, verbatim` · full text: [spec.md](../spec.md)

### AC-19 — authorization

> **Given** a team lead who cannot read the clone, or cannot write to the chosen output location, with their own permissions on this machine
> **When** the team lead runs the tool
> **Then** the tool stops, names the location it was not allowed to read or write, and writes no partial report; it never asks for, stores or uses any other credentials than the team lead's own
>
> — `spec.md §5, AC-19, verbatim` · full text: [spec.md](../spec.md)

### AC-20 — error

> **Given** a machine on which the version-control tool the analysis relies on is not installed or not reachable
> **When** the team lead runs the tool
> **Then** the tool stops at once and tells the team lead that this tool must be installed and reachable, and writes no report
>
> — `spec.md §5, AC-20, verbatim` · full text: [spec.md](../spec.md)

## Checklist

- [ ] `runGit(args, opts)` via `execFile`/`spawn` with an argument array; env adds `GIT_CONFIG_GLOBAL=/dev/null`, `GIT_CONFIG_NOSYSTEM=1`, `GIT_OPTIONAL_LOCKS=0`, lazy fetch off; prefix `-c core.fsmonitor=false`; `ENOENT` → `GIT_MISSING`; non-zero → `GIT_FAILED` with subcommand + first stderr line — `src/git/run.ts`
- [ ] `streamGit(args, onLine)` for blame/log — line-by-line from stdout, never buffered whole
- [ ] `createPool(size)` bounded concurrency helper — `src/git/pool.ts`
- [ ] `probeGitVersion()` parses `git version X.Y.Z…` and compares to `MIN_GIT_VERSION` → `GIT_TOO_OLD` — `src/git/version.ts`
- [ ] `probeRepository(path)` → `{ root, gitDir, commonDir, headSha, headDateUtc }`: folder exists (`NOT_A_CLONE`), readable (`PERMISSION_DENIED` read), `rev-parse --show-toplevel` / `--absolute-git-dir` / `--git-common-dir`, `--is-bare-repository`, HEAD resolves (no commits), `--is-shallow-repository`, partial (promisor remote / `extensions.partialClone`) — `src/git/repo.ts`
- [ ] Integration tests on temp repos (normal, subfolder, linked worktree, bare, empty, shallow `clone --depth 1 file://…`, partial `clone --filter=blob:none`) and a PATH without git — `test/integration/git/`

## Edge cases

| Case | Behaviour |
|---|---|
| `<repo>` is a file, not a folder | `NOT_A_CLONE` `it is not inside a git repository` |
| Linked worktree | Root = the worktree's own top level; `commonDir` = main repo's `.git` (needed for T13's inside check) |
| Clone is both shallow and partial | Report the first detected (shallow), one line |
| Folder not readable (`chmod 000`) | `PERMISSION_DENIED` `cannot read <path>: <reason>`; skip the test when running as root |
| A git child writes to stderr but exits 0 | Not an error |
| Repository with a `core.hooksPath` or hooks | Never triggered: only read-only plumbing runs |

## Definition of Done

- [ ] `test/integration/git/repo.test.ts` proves AC-17 (not a clone / bare / empty), AC-17b (subfolder + linked worktree → root), AC-18 (shallow + partial), AC-19 (unreadable)
- [ ] `test/integration/git/run.test.ts` proves AC-20 (`GIT_MISSING` with git off PATH), `GIT_TOO_OLD` parsing, and that a hostile global config is not seen by the child
- [ ] every Hard Rule inlined above still holds
- [ ] lint + typecheck clean
