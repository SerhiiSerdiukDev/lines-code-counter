# Changelog — lines-code-counter

## lines-code-counter — `lcc` writes one offline HTML report of whose surviving lines make up a repository, now and month by month

**What:** `lcc <repo>` reads a local git clone through the system `git` and writes one
self-contained HTML file. The report shows:

- the surviving lines at the checked-out commit, by file type and by author (name and email),
  each with its share of the total;
- how that composition changed over the first-parent history, as a line chart and a
  stacked-column chart, with monthly or yearly points and a file type or author view. You switch
  between them in the browser, and the report never needs to be generated again.

Lock files, generated code, build output, vendored code, images and files that git treats as
binary are left out by default. You can add your own ignore patterns. One person's several email
addresses count as one author: the tool follows the repository's own `.mailmap`, and an optional
alias list in a JSON config file overrides it. The report works offline. It states that a line
belongs to whoever last changed it, and that the figures describe how the codebase is made up,
not anyone's productivity. It also warns that it contains names and email addresses and is meant
for internal use.

**Why:** a team lead wants to see what a codebase is made of and how that changed over time,
without a hosted service or a network connection ([spec](./spec.md) §1–§2). Load-bearing
decisions:

- the CLI and the report are two separate surfaces, and the report is one file with Chart.js
  inlined → [ADR-0001](./adr/0001-build-the-cli-and-the-report-as-two-surfaces.md);
- each sample point re-blames only the paths touched since the previous one, which keeps a
  full-history run affordable → [ADR-0002](./adr/0002-re-blame-only-paths-touched-since-the-previous-sample-point.md);
- authors are resolved per commit from one mailmap-pinned `git log` pass, and the alias list wins
  over the mailmap → [ADR-0003](./adr/0003-resolve-authors-per-commit-from-one-mailmap-pinned-log-pass.md);
- every chart view is computed in the pure analysis core, so the browser only switches between
  precomputed data → [ADR-0006](./adr/0006-precompute-every-chart-view-in-the-analysis-core.md);
- the run is orchestrated in an application-layer `pipeline` module behind ports →
  [ADR-0005](./adr/0005-orchestrate-the-run-in-an-application-layer-pipeline-module.md);
  ignore patterns are matched in-process ([ADR-0004](./adr/0004-match-ignore-patterns-in-process-with-the-ignore-library.md));
  the config is JSON ([ADR-0007](./adr/0007-use-a-json-configuration-file.md)).

**How to use** (full contract: [contracts/cli.md](./contracts/cli.md)):

```sh
npm ci && npm run build
node dist/cli/main.js ~/src/some-repo                      # → ./some-repo-lcc.html
node dist/cli/main.js ~/src/some-repo -o ~/reports/ \
  -i '**/__snapshots__/**' -c ~/lcc.json -j 8             # folder output, extra ignore, config, 8 blame jobs
```

`~/lcc.json`: `{"ignore": ["*.snap"], "aliases": [{"name": "Alice", "emails": ["alice@a.io", "alice@old.io"]}]}`.
Every refusal prints one `lcc: …` line on stderr and exits with a distinct code (`contracts/cli.md` §6).

**Operational notes:**

- Migration: none. The tool has no datastore.
- Feature flag / config: none. The config file is optional and is passed only with `-c`.
  Requirements: Node.js ≥ 24 and `git` on `PATH`. The tool never writes into the analysed
  repository. It refuses an output location inside it, and it refuses shallow and partial clones.
- Rollback: revert the merge commit. Nothing else holds state.
- Known gaps, deferred at review to spec §8 (owner: Serhii Serdiuk, due no later than 2027-01-31):
  F-14 and I-01 … I-13. These include a valueless `diff.<driver>.binary` key that is not honoured
  (I-01), an internal error with a repository-local `log.showSignature=true` on a signed HEAD
  (I-03), and a multi-line stderr message on a malformed config file (I-04). Spec §8 also holds the
  runtime target for large repositories (roadmap step 6), which is still open.

**Acceptance criteria delivered:** AC-01, AC-02, AC-02b, AC-02c, AC-03, AC-03b, AC-04 … AC-15,
AC-15b, AC-16, AC-16b, AC-17, AC-17b, AC-18 … AC-22. Together they guarantee the following
outcomes. A run writes one offline report, or it refuses before analysing and leaves any earlier
report untouched. The file-type, author and overall totals always agree. The monthly series has no
gaps, and a yearly value is the year-end composition, not a sum. The analysed repository is left
exactly as it was.
