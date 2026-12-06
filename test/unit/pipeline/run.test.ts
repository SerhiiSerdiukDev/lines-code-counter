import { describe, expect, it } from 'vitest';

import { buildAliasLookup } from '../../../src/config/aliases.js';
import { mergePatterns } from '../../../src/config/ignorePatterns.js';
import type { GitPort, RepoInfo, TreeEntryWithBlob } from '../../../src/pipeline/ports.js';
import type { PreflightResult } from '../../../src/pipeline/preflight.js';
import { runAnalysis } from '../../../src/pipeline/run.js';
import { AppError, GitFailedError } from '../../../src/shared/errors.js';

const C1 = '1'.repeat(40);
const C2 = '2'.repeat(40);
const C3 = '3'.repeat(40);

const REPO: RepoInfo = { root: '/repo', gitDir: '/repo/.git', commonDir: '/repo/.git', headSha: C3, headDateUtc: '2024-04-10T00:00:00Z' };

const e = (path: string, blobSha: string, mode = '100644'): TreeEntryWithBlob => ({ path, mode, blobSha });
const TREES: Record<string, TreeEntryWithBlob[]> = {
  [C1]: [e('a.ts', 'a1'), e('b.md', 'b1'), e('img.bin', 'x1'), e('dist/x.js', 'd1'), e('link', 'k1', '120000')],
  [C2]: [e('a.ts', 'a2'), e('b.md', 'b1'), e('img.bin', 'x1'), e('dist/x.js', 'd1'), e('new.ts', 'n1')],
  [C3]: [e('a.ts', 'a2'), e('b.md', 'b1'), e('img.bin', 'x1'), e('new.ts', 'n1'), e('big.psd', 'l1')],
};
const TOUCHED: Record<string, string[]> = { [`${C1}..${C2}`]: ['a.ts', 'new.ts', 'dist/x.js'], [`${C2}..${C3}`]: ['b.md', 'big.psd'] };
const BLAME: Record<string, Record<string, number>> = {
  [`${C1}:a.ts`]: { [C1]: 3 },
  [`${C1}:b.md`]: { [C1]: 2 },
  [`${C2}:a.ts`]: { [C1]: 2, [C2]: 2 },
  [`${C2}:new.ts`]: { [C2]: 5 },
  [`${C3}:b.md`]: { [C1]: 2 },
};

function fakeGit(over: Partial<GitPort> = {}, delay = false) {
  const blamed: string[] = [];
  const wait = () => (delay ? new Promise((r) => setTimeout(r, Math.random() * 5)) : Promise.resolve());
  const git: GitPort = {
    probeVersion: () => Promise.resolve(),
    probeRepository: () => Promise.resolve(REPO),
    readTimeline: () =>
      Promise.resolve([
        { sha: C3, committerDateUtc: '2024-04-10T00:00:00Z' },
        { sha: C2, committerDateUtc: '2024-02-10T00:00:00Z' },
        { sha: C1, committerDateUtc: '2024-01-05T00:00:00Z' },
      ]),
    readIdentities: () =>
      Promise.resolve([
        { sha: C1, rawEmail: 'a@example.test', rawName: 'Test User', mappedEmail: 'a@example.test', mappedName: 'Test User', committerDateUtc: '2024-01-05T00:00:00Z' },
        { sha: C2, rawEmail: 'b@example.test', rawName: 'Other User', mappedEmail: 'b@example.test', mappedName: 'Other User', committerDateUtc: '2024-02-10T00:00:00Z' },
        { sha: C3, rawEmail: 'a@example.test', rawName: 'Test User', mappedEmail: 'a@example.test', mappedName: 'Test User', committerDateUtc: '2024-04-10T00:00:00Z' },
      ]),
    touchedPaths: (_root, from, to) => Promise.resolve(new Set(TOUCHED[`${from}..${to}`] ?? [])),
    listTree: (_root, sha) => Promise.resolve(TREES[sha] ?? []),
    binaryPaths: (_root, sha, paths) =>
      Promise.resolve(new Set(sha === C1 && (paths === undefined || paths.includes('img.bin')) ? ['img.bin'] : [])),
    lfsPointers: (_root, entries) => Promise.resolve(new Set(entries.filter((x) => x.blobSha === 'l1').map((x) => x.path))),
    blameCounts: async (_root, sha, path) => {
      await wait();
      blamed.push(`${sha.slice(0, 1)}:${path}`);
      return new Map(Object.entries(BLAME[`${sha}:${path}`] ?? {}));
    },
    ...over,
  };
  return { git, blamed };
}

const PRE: PreflightResult = {
  patterns: mergePatterns({ cli: [] }),
  aliases: buildAliasLookup([]),
  repo: REPO,
  reportPath: '/out/repo-lcc.html',
};
const opts = (jobs = 2) => ({ jobs, clock: { now: () => 0 }, progress: () => undefined });

describe('pipeline/run — runAnalysis (ADR-0002)', () => {
  it('blames every counted path at the first point, then only new or touched counted paths', async () => {
    const { git, blamed } = fakeGit();
    await runAnalysis(PRE, git, opts());
    expect(blamed.sort()).toEqual(['1:a.ts', '1:b.md', '2:a.ts', '2:new.ts', '3:b.md'].sort());
  });

  it('builds monthly views with gap months repeating the previous composition (AC-08, AC-10)', async () => {
    const { git } = fakeGit();
    const { model } = await runAnalysis(PRE, git, opts());
    const view = model.data.views.monthlyFileType;
    expect(view.periods).toEqual(['2024-01', '2024-02', '2024-03', '2024-04']);
    expect(view.totals).toEqual([5, 11, 11, 11]);
    expect(model.data.views.monthlyAuthor.series.map((s) => [s.key, s.values])).toEqual([
      ['b@example.test', [0, 7, 7, 7]],
      ['a@example.test', [5, 4, 4, 4]],
    ]);
  });

  it('fills the report model: head, tables, patterns, binary count, overrides', async () => {
    const { git } = fakeGit();
    const { model, timings } = await runAnalysis(PRE, git, opts());
    expect(model.repoRoot).toBe('/repo');
    expect(model.head).toEqual({ sha: C3, committerDateUtc: '2024-04-10T00:00:00Z' });
    expect(model.tables.total).toBe(11);
    expect(model.tables.byFileType.map((r) => [r.key, r.lines])).toEqual([['.ts', 9], ['.md', 2]]);
    expect(model.tables.byAuthor.map((r) => [r.label, r.email, r.lines])).toEqual([
      ['Other User', 'b@example.test', 7],
      ['Test User', 'a@example.test', 4],
    ]);
    expect(model.binaryExcluded).toBe(1);
    expect(model.patterns).toEqual(PRE.patterns);
    expect(model.overrides).toEqual([]);
    expect(model.data.schemaVersion).toBe(1);
    expect(timings.map((t) => t.phase)).toEqual(['reading history', 'resolving authors', 'sampling']);
  });

  it('counts distinct non-UTF-8 names skipped at any sample point, not only at HEAD (review H-05)', async () => {
    const bad = (path: string): TreeEntryWithBlob => ({ path, mode: '100644', blobSha: `z-${path}`, invalidName: true });
    const extra: Record<string, TreeEntryWithBlob[]> = { [C1]: [bad('caf\u00e9.txt'), bad('caf\u00e8.txt')], [C2]: [bad('caf\u00e9.txt')] };
    const { git } = fakeGit({ listTree: (_root, sha) => Promise.resolve([...(TREES[sha] ?? []), ...(extra[sha] ?? [])]) });
    const { model } = await runAnalysis(PRE, git, opts());
    expect(model.invalidNamesSkipped).toBe(2);
    expect(model.data.views.monthlyFileType.totals).toEqual([5, 11, 11, 11]);
  });

  it('gives the same model whatever --jobs is', async () => {
    const one = await runAnalysis(PRE, fakeGit({}, true).git, opts(1));
    const many = await runAnalysis(PRE, fakeGit({}, true).git, opts(16));
    expect(JSON.stringify(many.model)).toBe(JSON.stringify(one.model));
  });

  it('re-blames a path that left the counted set and came back', async () => {
    const trees = { ...TREES, [C2]: (TREES[C2] ?? []).filter((x) => x.path !== 'b.md') };
    const { git, blamed } = fakeGit({ listTree: (_r, sha) => Promise.resolve(trees[sha] ?? []) });
    await runAnalysis(PRE, git, opts());
    expect(blamed).toContain('3:b.md');
    expect(blamed.filter((b) => b.endsWith('b.md'))).toHaveLength(2);
  });

  it('re-blames a path whose blob changed even when the touched list misses its name (review G-01)', async () => {
    const { git, blamed } = fakeGit({ touchedPaths: () => Promise.resolve(new Set<string>()) });
    await runAnalysis(PRE, git, opts());
    expect(blamed).toContain('2:a.ts');
    expect(blamed).not.toContain('3:a.ts');
  });

  it('adds the sample point to a failing git command (GIT_FAILED)', async () => {
    const { git } = fakeGit({
      blameCounts: (_r, sha) =>
        sha === C2 ? Promise.reject(new GitFailedError('blame', 'fatal: bad object')) : Promise.resolve(new Map([[C1, 1]])),
    });
    let err: unknown;
    try {
      await runAnalysis(PRE, git, opts());
    } catch (x) {
      err = x;
    }
    expect((err as AppError).code).toBe('GIT_FAILED');
    expect((err as AppError).message).toMatch(/^git blame failed at 2024-02 \(222222222222\) for "(a|new)\.ts": fatal: bad object$/);
  });

  it('starts no new blame and reports no progress once a blame has failed (review F-13)', async () => {
    const files = Array.from({ length: 20 }, (_, i) => e(`f${String(i).padStart(2, '0')}.ts`, `b${i}`));
    const started: string[] = [];
    const { git } = fakeGit({
      readTimeline: () => Promise.resolve([{ sha: C1, committerDateUtc: '2024-01-05T00:00:00Z' }]),
      listTree: () => Promise.resolve(files),
      blameCounts: async (_root, _sha, path) => {
        started.push(path);
        if (path === 'f00.ts') throw new GitFailedError('blame', 'fatal: bad object');
        await new Promise((r) => setTimeout(r, 5));
        return new Map([[C1, 1]]);
      },
    });
    let t = 0;
    let failed = false;
    const late: unknown[] = [];
    const run = runAnalysis(PRE, git, {
      jobs: 2,
      clock: { now: () => (t += 60_000) },
      progress: (event) => {
        if (failed) late.push(event);
      },
    });
    await expect(run).rejects.toThrow(/^git blame failed/);
    failed = true;
    await new Promise((r) => setTimeout(r, 50));
    expect(started).toEqual(['f00.ts', 'f01.ts']);
    expect(late).toEqual([]);
  });

  it('names the checked-out commit when the history or identity pass fails (review F-15)', async () => {
    for (const over of [
      { readTimeline: () => Promise.reject(new GitFailedError('log', 'fatal: bad object')) },
      { readIdentities: () => Promise.reject(new GitFailedError('log', 'fatal: bad object')) },
    ]) {
      const { git } = fakeGit(over);
      let err: unknown;
      try {
        await runAnalysis(PRE, git, opts());
      } catch (x) {
        err = x;
      }
      expect((err as AppError).message).toBe('git log failed at 2024-04 (333333333333): fatal: bad object');
    }
  });

  it('propagates TOTALS_MISMATCH from the per-point totals check (AC-04)', async () => {
    const { git } = fakeGit({ blameCounts: () => Promise.resolve(new Map([[C1, Number.NaN]])) });
    let err: unknown;
    try {
      await runAnalysis(PRE, git, opts());
    } catch (x) {
      err = x;
    }
    expect((err as AppError).code).toBe('TOTALS_MISMATCH');
    expect((err as AppError).message).toMatch(/^internal error: totals differ at 2024-01 /);
  });

  it('emits progress events through the sink once the clock passes 10 s', async () => {
    let t = 0;
    const events: string[] = [];
    const { git } = fakeGit();
    await runAnalysis(PRE, git, { jobs: 1, clock: { now: () => (t += 3_000) }, progress: (ev) => events.push(ev.phase) });
    expect(events.length).toBeGreaterThan(0);
    expect(events).toContain('sampling');
  });
});
