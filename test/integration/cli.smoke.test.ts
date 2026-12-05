import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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

  it('an unknown flag exits non-zero with a one-line usage message on stderr', () => {
    const res = lcc('--no-such-flag');
    expect(res.status).not.toBe(0);
    expect(res.stdout).toBe('');
    const lines = res.stderr.trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^lcc: .*Usage: lcc/);
  });
});
