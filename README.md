# lines-code-counter (`lcc`)

`lcc` is a local command-line tool. It reads a git repository's history and writes **one
self-contained HTML report** showing which file types and which authors the surviving lines of
the codebase belong to: at the checked-out commit, and month by month and year by year back to
the first commit.

A line counts for whoever last changed it, the way `git blame` assigns lines. The figures
describe what the codebase is made of. They are **not** a measure of anyone's productivity or
contribution.

## What the report shows

- **Composition tables** at the checked-out commit: surviving lines per file type and per author
  (name and email), each with its share of the total. The file-type, author and overall totals
  are always equal.
- **A line chart and a stacked-column chart** over the first-parent history:
  - The **monthly** view has one point per month, with no gaps: a month without commits carries
    the previous month's composition.
  - The **yearly** view shows each year's composition at its last sample point. That is December,
    or the checked-out commit for an unfinished year, which is marked incomplete.
  - You can switch the charts between **file types** and **authors**.
  - Each chart shows at most 10 series. The rest are grouped into «others».
- The ignore patterns that were in effect, how many binary files were excluded, and any alias
  overrides.

The report is one `.html` file with Chart.js and the data inlined. It opens offline, and nothing
from the analysed repository runs in the browser. It contains contributors' names and email
addresses, so treat it as internal.

## Requirements

- Node.js **24** or newer
- `git` **2.45.0** or newer on `PATH`
- A **complete local clone**. Shallow and partial clones are refused, because analysing them
  would need the network. `lcc` never clones or fetches.

## Install and run

```sh
npm ci
npm run build
node dist/cli/main.js ~/src/some-repo            # writes ./some-repo-lcc.html
```

The package exposes the binary `lcc`. After `npm link`, you can run `lcc ~/src/some-repo`.

```
Usage: lcc [options] <repo>

  -o, --output <path>     report file, or a folder to write <repo-name>-lcc.html into
                          (default: ./<repo-name>-lcc.html; never inside <repo>)
  -c, --config <path>     JSON configuration file with "ignore" and "aliases"
  -i, --ignore <pattern>  extra ignore pattern (repeatable; "!" is not supported)
  -j, --jobs <n>          concurrent git blame processes (default: CPU count)
      --verbose           phase timings, and stacks for internal errors
  -h, --help              show this help
  -v, --version           show the version
```

`<repo>` may be any folder inside a clone, or a linked worktree. `lcc` analyses the whole
repository it belongs to.

### Examples

```sh
# Write the report into a folder and skip snapshot files.
lcc ~/src/some-repo -o ~/reports/ -i '**/__snapshots__/**'

# Use a config file and 8 parallel blame processes.
lcc ~/src/some-repo -c ~/lcc.json -j 8
```

## Ignoring files

By default, `lcc` leaves out common noise:

- lock files (`package-lock.json`, `pnpm-lock.yaml`, `*.lock`, …)
- minified and generated code (`*.min.js`, `*.map`, `*.generated.*`, `__generated__/`)
- build output (`dist/`, `build/`, `out/`, `coverage/`, `.next/`)
- vendored code (`vendor/`, `node_modules/`, `third_party/`)
- archives, binaries, fonts and images
- any file that git itself treats as binary

You can add your own patterns with `-i` or in the config file. They use the `.gitignore` syntax
and are matched case-sensitively against the path from the repository root. The analysed
repository's own `.gitignore` is not used. Patterns that start with `!` are rejected.

## Configuration file

The configuration file is optional. You pass it with `-c`. It must be strict JSON (no comments
or trailing commas), and both keys are optional:

```json
{
  "ignore": ["*.snap", "fixtures/"],
  "aliases": [
    { "name": "Alice Example", "emails": ["alice@example.com", "alice@old-domain.example"] }
  ]
}
```

**Author merging:**

- The analysed repository's own `.mailmap` is applied automatically.
- The `aliases` list merges further addresses into one person, shown under the given `name`.
- If the alias list and the mailmap disagree about an address, the alias list wins, and the report
  says so.
- Listing the same address for two people is an error.

## Guarantees

- **Read-only.** `lcc` never checks out, writes into or reconfigures the analysed repository. It
  reads history with `git ls-tree` and `git blame <rev>`. Uncommitted changes are ignored, and
  the report describes committed history only.
- **All or nothing.** The report is written atomically. When a run fails, an existing report at
  the output path is left byte-for-byte unchanged.
- **No network.** `lcc` makes no network calls of its own, and it never uses credentials other
  than your own.

## Exit codes

Every expected failure prints one `lcc: …` line on stderr and exits with its own code.

| Code | Meaning |
|---:|---|
| 0 | Success |
| 1 | Internal error (`--verbose` prints the stack) |
| 2 | Usage error |
| 3 | Configuration file missing, unreadable or invalid |
| 4 | Ignore pattern not accepted |
| 5 | The alias list maps one address to two people |
| 6 | `git` not found on `PATH` |
| 7 | `git` older than 2.45.0 |
| 8 | Not an analysable clone (not a repository, bare, or no commits) |
| 9 | Shallow or partial clone |
| 10 | Output location is inside the analysed repository |
| 11 | Permission denied (reading the clone or writing the report) |
| 12 | A `git` command failed during the analysis |

The full contract is in [`docs/features/lines-code-counter/contracts/cli.md`](docs/features/lines-code-counter/contracts/cli.md).

## Development

| Purpose | Command |
|---|---|
| Install | `npm ci` |
| Build (`tsc` → `dist/`) | `npm run build` |
| Unit + integration tests | `npm test` |
| Browser tests (headless Chromium; install it once with `npx playwright-core install --only-shell chromium`) | `npm run test:browser` |
| Lint / typecheck | `npm run lint` / `npm run typecheck` |

The code is TypeScript (strict, ESM) on Node.js 24, with no CLI framework. It is built as a
pipeline: `cli → pipeline → (git, analysis) → report`. All dependencies point inward to the
pure `analysis` core. More detail:

- [Architecture map](docs/architecture-map.md)
- [Feature spec](docs/features/lines-code-counter/spec.md)
- [Architecture document (SAD)](docs/features/lines-code-counter/sad.md)
- [Changelog](docs/features/lines-code-counter/changelog.md)
- [Roadmap](docs/roadmap.md)

## License

[MIT](LICENSE) © 2026 Serhii Serdiuk. The report inlines [Chart.js](https://www.chartjs.org/)
(MIT), and the report carries Chart.js's licence text.
