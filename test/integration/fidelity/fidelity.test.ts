import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildIgnoreMatcher } from '../../../src/analysis/countedEntries.js';
import { fileTypeOf } from '../../../src/analysis/fileType.js';
import { selectSamplePoints } from '../../../src/analysis/samplePoints.js';
import { DEFAULT_NOISE_PATTERNS } from '../../../src/config/ignorePatterns.js';
import { cliEntry } from '../../helpers/buildCli.js';
import { ALIAS_NAME, buildFidelityRepo, FIDELITY_CONFIG, removeDir, writeHostileConfig } from '../../helpers/fixtures.js';
import { snapshotRepoState, type RepoState } from '../../helpers/repoState.js';
import type { TempRepo } from '../../helpers/tempRepo.js';

interface View {
  periods: string[];
  totals: number[];
  series: { key: string; label: string; values: number[] }[];
}
interface Data {
  views: { monthlyFileType: View; monthlyAuthor: View; yearlyFileType: View; yearlyAuthor: View };
}

const CLEAN_ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ALIAS: Record<string, string> = { 'b@example.test': 'b@example.test', 'c@example.test': 'b@example.test', 'd@example.test': 'b@example.test' };

function dataOf(html: string): Data {
  return JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '') as Data;
}

/** Naive oracle: blame every counted file at every sample point with plain git. */
function oracle(dir: string): { periods: string[]; byAuthor: Map<string, number>[]; byType: Map<string, number>[] } {
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir, env: CLEAN_ENV, encoding: 'utf8', maxBuffer: 1 << 26 });
  const timeline = g(['log', '--first-parent', '--format=%H %cI', 'HEAD'])
    .trim()
    .split('\n')
    .map((l) => {
      const [sha = '', date = ''] = l.split(' ');
      return { sha, committerDateUtc: date };
    });
  const authorOf = new Map<string, string>();
  for (const l of g(['log', '--use-mailmap', '--format=%H %aE', 'HEAD']).trim().split('\n')) {
    const [sha = '', email = ''] = l.split(' ');
    const lower = email.toLowerCase();
    authorOf.set(sha, ALIAS[lower] ?? lower);
  }
  // raw address d@ is alias-listed: the alias list wins over the mailmap (AC-15b)
  for (const l of g(['log', '--format=%H %ae', 'HEAD']).trim().split('\n')) {
    const [sha = '', raw = ''] = l.split(' ');
    const alias = ALIAS[raw.toLowerCase()];
    if (alias !== undefined) authorOf.set(sha, alias);
  }
  const noise = buildIgnoreMatcher(DEFAULT_NOISE_PATTERNS);
  const points = selectSamplePoints(timeline);
  const byAuthor: Map<string, number>[] = [];
  const byType: Map<string, number>[] = [];
  const emptyTree = g(['hash-object', '-t', 'tree', '/dev/null']).trim();
  for (const { sha } of points) {
    const a = new Map<string, number>();
    const t = new Map<string, number>();
    // Naive binary judgement: every file at this point against the empty tree.
    const binary = new Set(
      g(['diff', '--numstat', '-z', '--no-renames', emptyTree, sha])
        .split('\0')
        .filter((r) => r.startsWith('-\t-\t'))
        .map((r) => r.slice(4)),
    );
    const files = g(['ls-tree', '-r', '-z', sha])
      .split('\0')
      .filter((r) => r.startsWith('100'))
      .map((r) => r.slice(r.indexOf('\t') + 1))
      .filter((p) => !noise(p) && !binary.has(p));
    for (const path of files) {
      for (const line of g(['blame', '-l', '-s', '--root', sha, '--', path]).split('\n')) {
        if (line === '') continue;
        const author = authorOf.get(line.slice(0, 40)) ?? `?${line.slice(0, 40)}`;
        a.set(author, (a.get(author) ?? 0) + 1);
        t.set(fileTypeOf(path), (t.get(fileTypeOf(path)) ?? 0) + 1);
      }
    }
    byAuthor.push(a);
    byType.push(t);
  }
  return { periods: points.map((p) => p.month), byAuthor, byType };
}

describe('figure fidelity (QG-1, ADR-0002, ADR-0003)', () => {
  let repo: TempRepo;
  let work: string;
  let configPath: string;
  let baseline: string;
  let stateBefore: RepoState;

  const lcc = (out: string, extra: string[] = [], env: NodeJS.ProcessEnv = process.env) => {
    const res = spawnSync(process.execPath, [cliEntry, '-c', configPath, '-o', join(work, out), ...extra, repo.dir], {
      cwd: work,
      env,
      encoding: 'utf8',
    });
    expect(res.stderr).toMatch(/^lcc: report written/);
    expect(res.status).toBe(0);
    return readFileSync(join(work, out), 'utf8');
  };

  beforeAll(() => {
    repo = buildFidelityRepo();
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-fidelity-')));
    configPath = join(work, 'lcc.json');
    writeFileSync(configPath, JSON.stringify(FIDELITY_CONFIG));
    stateBefore = snapshotRepoState(repo.dir);
    baseline = lcc('baseline.html');
  });
  afterAll(() => {
    repo.cleanup();
    removeDir(work);
  });

  it('matches naive per-point blame for every author and file type at every sample point (AC-04)', () => {
    const data = dataOf(baseline);
    const truth = oracle(repo.dir);
    const view = data.views.monthlyAuthor;
    expect(view.periods).toEqual(truth.periods);
    expect(view.periods[0]).toBe('2022-11');
    expect(view.periods.at(-1)).toBe('2024-02');
    expect(view.periods).toHaveLength(16);
    // The fixture's binary→text and symlink→binary steps are visible in the figures.
    const ts = data.views.monthlyFileType.series.find((x) => x.key === '.ts')?.values ?? [];
    const at = (month: string): number => ts[view.periods.indexOf(month)] ?? -1;
    expect(at('2023-09') - at('2023-08')).toBe(2);
    // The newline- and BOM-named files gain two lines each from Other User in 2024-01 (review G-01).
    const b = view.series.find((x) => x.key === 'b@example.test')?.values ?? [];
    expect(b[view.periods.indexOf('2024-01')]! - b[view.periods.indexOf('2023-12')]!).toBe(4);
    view.periods.forEach((_, i) => {
      const reported = new Map(view.series.map((s) => [s.key, s.values[i] ?? 0]));
      const expected = truth.byAuthor[i] ?? new Map<string, number>();
      for (const key of new Set([...reported.keys(), ...expected.keys()])) {
        expect(reported.get(key) ?? 0, `${view.periods[i]} ${key}`).toBe(expected.get(key) ?? 0);
      }
      const types = new Map(data.views.monthlyFileType.series.map((s) => [s.key, s.values[i] ?? 0]));
      for (const key of new Set([...types.keys(), ...(truth.byType[i]?.keys() ?? [])])) {
        expect(types.get(key) ?? 0, `${view.periods[i]} ${key}`).toBe(truth.byType[i]?.get(key) ?? 0);
      }
      expect(data.views.monthlyFileType.totals[i]).toBe(view.totals[i]);
    });
  });

  it('merges the mailmapped address into one author without configuration (AC-13)', () => {
    // A run with no -c at all, so the committed .mailmap alone does the merge (review G-14).
    const out = join(work, 'no-config.html');
    const res = spawnSync(process.execPath, [cliEntry, '-o', out, repo.dir], { cwd: work, encoding: 'utf8' });
    expect(res.stderr).toBe('lcc: report written\n');
    const html = readFileSync(out, 'utf8');
    const keys = dataOf(html).views.monthlyAuthor.series.map((s) => s.key);
    expect(keys).toContain('a@example.test');
    expect(keys).not.toContain('a-old@example.test');
    expect(html).not.toContain('a-old@example.test</td>');
    expect(html).not.toContain(ALIAS_NAME);
  });

  it('merges alias-listed addresses under the alias name (AC-14)', () => {
    const series = dataOf(baseline).views.monthlyAuthor.series;
    expect(series.map((s) => s.key).sort()).toEqual(['a@example.test', 'b@example.test']);
    // The alias list's name, used by no commit, labels the merged author (review G-13).
    expect(series.find((s) => s.key === 'b@example.test')?.label).toBe(ALIAS_NAME);
    const authorTable = /<section id="by-author">([\s\S]*?)<\/section>/.exec(baseline)?.[1] ?? '';
    expect(authorTable).toMatch(/<td>Other Person \(alias\)<\/td>\s*<td>b@example\.test<\/td>/);
    expect(baseline).not.toContain('c@example.test</td>');
    // The alias run leaves the repository exactly as it was (AC-21).
    expect(snapshotRepoState(repo.dir)).toEqual(stateBefore);
  });

  it('lists the alias override of the repository mailmap (AC-15b)', () => {
    const overrides = /<section id="overrides">([\s\S]*?)<\/section>/.exec(baseline)?.[1] ?? '';
    expect(overrides).toContain('<td>d@example.test</td>');
    expect(overrides).toContain('Test User &lt;a@example.test&gt;');
    expect(overrides).toContain(`${ALIAS_NAME} &lt;b@example.test&gt;`);
  });

  it('gives a byte-identical report under a hostile personal git configuration', () => {
    const hostile = writeHostileConfig(join(work, 'home'));
    const env = {
      ...process.env,
      HOME: join(work, 'home'),
      XDG_CONFIG_HOME: join(work, 'home'),
      GIT_CONFIG_GLOBAL: hostile,
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'blame.ignoreRevsFile',
      GIT_CONFIG_VALUE_0: join(work, 'home', 'ignore-revs'),
    };
    expect(lcc('hostile.html', [], env)).toBe(baseline);
  });

  it('gives a byte-identical report with a dirty .mailmap and .gitattributes (AC-21)', () => {
    const status = (): string => execFileSync('git', ['status', '--porcelain'], { cwd: repo.dir, env: CLEAN_ENV, encoding: 'utf8' });
    writeFileSync(join(repo.dir, '.mailmap'), 'Hijacked <h@example.test> <b@example.test>\n');
    writeFileSync(join(repo.dir, '.gitattributes'), '*.ts binary\n');
    const before = status();
    try {
      expect(lcc('dirty.html')).toBe(baseline);
      expect(status()).toBe(before);
    } finally {
      execFileSync('git', ['checkout', '--quiet', '--', '.mailmap'], { cwd: repo.dir, env: CLEAN_ENV });
      execFileSync('rm', ['-f', join(repo.dir, '.gitattributes')]);
    }
  });

  it('is deterministic across runs and --jobs values', () => {
    expect(lcc('again.html')).toBe(baseline);
    expect(lcc('jobs1.html', ['--jobs', '1'])).toBe(baseline);
    expect(lcc('jobs8.html', ['--jobs', '8'])).toBe(baseline);
  });
});
