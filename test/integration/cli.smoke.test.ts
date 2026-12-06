import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliEntry, repoRoot } from '../helpers/buildCli.js';
import { createTempRepo, type TempRepo } from '../helpers/tempRepo.js';

const pkg = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as { version: string };

describe('lcc CLI (skeleton smoke)', () => {
  let repo: TempRepo;

  beforeAll(() => {
    repo = createTempRepo();
    repo.commit(
      { 'README.md': 'hello\n' },
      { author: { name: 'Ada', email: 'ada@example.test' }, date: '2024-01-15T12:00:00Z', message: 'init' },
    );
  });

  afterAll(() => {
    repo.cleanup();
  });

  const lcc = (...args: string[]) =>
    spawnSync(process.execPath, [cliEntry, ...args], { cwd: repo.dir, encoding: 'utf8' });

  it('the temp repo has exactly one commit with the fixed author', () => {
    expect(repo.git(['rev-list', '--count', 'HEAD'])).toBe('1');
    expect(repo.git(['log', '-1', '--format=%ae %aI'])).toBe('ada@example.test 2024-01-15T12:00:00Z');
  });

  it('--version prints the package version and exits 0', () => {
    const res = lcc('--version');
    expect(res.status).toBe(0);
    expect(res.stdout.trim()).toBe(pkg.version);
  });

  it('no arguments is a usage error (exit 2)', () => {
    const res = lcc();
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    expect(res.stderr).toBe('lcc: missing <repo>. Usage: lcc [options] <repo>\n');
  });

  it('--help prints the help text and exits 0', () => {
    const res = lcc('--help');
    expect(res.status).toBe(0);
    expect(res.stdout).toMatch(/^Usage: lcc \[options\] <repo>\n/);
  });

  it('an unknown flag exits 2 with a one-line usage message on stderr', () => {
    const res = lcc('--no-such-flag');
    expect(res.status).toBe(2);
    expect(res.stdout).toBe('');
    const lines = res.stderr.trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^lcc: .*Usage: lcc/);
  });

  it('an extra positional and a bad --jobs each exit 2 with the reason and the usage line (review H-09)', () => {
    for (const args of [[repo.dir, repo.dir], ['--jobs', '0', repo.dir], ['--jobs', 'many', repo.dir], ['--jobs', '1.5', repo.dir]]) {
      const res = lcc(...args);
      expect(res.status).toBe(2);
      expect(res.stdout).toBe('');
      expect(res.stderr).toMatch(/^lcc: [^\n]+\. Usage: lcc \[options\] <repo>\n$/);
    }
  });

  it('a single commit gives one sample point and a yearly value marked incomplete (review H-09)', () => {
    const out = join(repo.dir, '..', `${basename(repo.dir)}-single.html`);
    const res = lcc('-o', out, repo.dir);
    expect(res.stderr).toBe('lcc: report written\n');
    expect(res.status).toBe(0);
    const html = readFileSync(out, 'utf8');
    rmSync(out);
    const data = JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '') as {
      views: Record<string, { periods: string[]; totals: number[]; incompleteLastPeriod: boolean }>;
    };
    expect(data.views.monthlyFileType?.periods).toEqual(['2024-01']);
    expect(data.views.monthlyFileType?.totals).toEqual([1]);
    expect(data.views.yearlyFileType?.periods).toEqual(['2024']);
    expect(data.views.yearlyFileType?.incompleteLastPeriod).toBe(true);
    expect(data.views.yearlyAuthor?.incompleteLastPeriod).toBe(true);
  });
});
