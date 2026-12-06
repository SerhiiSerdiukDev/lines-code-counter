import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createPool } from '../../../src/git/pool.js';
import { runGit, runGitBuffer, streamGit } from '../../../src/git/run.js';
import { isAtLeast, MIN_GIT_VERSION, parseGitVersion, probeGitVersion } from '../../../src/git/version.js';
import { AppError } from '../../../src/shared/errors.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

async function rejection(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected an AppError');
}

describe('git/run — runGit and streamGit', () => {
  let repo: TempRepo;
  const savedEnv = { ...process.env };

  beforeAll(() => {
    repo = createTempRepo();
    repo.commit({ 'a.txt': 'one\ntwo\n' }, { author: { name: 'Test User', email: 'tu@example.test' }, date: '2024-01-15T12:00:00Z', message: 'init' });
  });
  afterAll(() => repo.cleanup());
  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('runs a read-only command and returns stdout', async () => {
    expect((await runGit(['rev-list', '--count', 'HEAD'], { cwd: repo.dir })).trim()).toBe('1');
  });

  it('streams stdout line by line', async () => {
    const lines: string[] = [];
    await streamGit(['cat-file', '-p', 'HEAD:a.txt'], { cwd: repo.dir }, (line) => lines.push(line));
    expect(lines).toEqual(['one', 'two']);
  });

  it('raises GIT_MISSING when git is not on PATH (AC-20)', async () => {
    process.env.PATH = '/nonexistent-lcc-path';
    const err = await rejection(runGit(['--version'], { cwd: repo.dir }));
    expect(err.code).toBe('GIT_MISSING');
    expect(err.message).toBe('git was not found on PATH; install git and make sure the git command is reachable');
    const err2 = await rejection(streamGit(['--version'], { cwd: repo.dir }, () => undefined));
    expect(err2.code).toBe('GIT_MISSING');
  });

  it.skipIf(process.getuid?.() === 0)('raises GIT_MISSING when the git on PATH cannot be started (AC-20, review F-04)', async () => {
    const bin = mkdtempSync(join(tmpdir(), 'lcc-badgit-'));
    try {
      writeFileSync(join(bin, 'git'), '#!/bin/sh\nexit 0\n');
      chmodSync(join(bin, 'git'), 0o644);
      process.env.PATH = bin;
      expect((await rejection(runGit(['--version'], { cwd: repo.dir }))).code).toBe('GIT_MISSING');
      expect((await rejection(streamGit(['--version'], { cwd: repo.dir }, () => undefined))).code).toBe('GIT_MISSING');
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });

  it('raises GIT_MISSING when spawn throws ENOTDIR or ELOOP at once (AC-20, review G-03)', async () => {
    const bin = mkdtempSync(join(tmpdir(), 'lcc-badpath-'));
    try {
      // PATH names a regular file: spawn throws ENOTDIR synchronously.
      writeFileSync(join(bin, 'plain'), '');
      // A `git` that is a symlink to itself: spawn throws ELOOP synchronously.
      mkdirSync(join(bin, 'loop'));
      symlinkSync(join(bin, 'loop', 'git'), join(bin, 'loop', 'git'));
      for (const path of [join(bin, 'plain'), join(bin, 'loop')]) {
        process.env.PATH = path;
        expect((await rejection(runGit(['--version'], { cwd: repo.dir }))).code, path).toBe('GIT_MISSING');
        expect((await rejection(streamGit(['--version'], { cwd: repo.dir }, () => undefined))).code, path).toBe('GIT_MISSING');
        expect((await rejection(runGitBuffer(['--version'], { cwd: repo.dir }))).code, path).toBe('GIT_MISSING');
      }
    } finally {
      rmSync(bin, { recursive: true, force: true });
    }
  });

  it.skipIf(process.getuid?.() === 0)('names a working folder that cannot be entered instead of GIT_MISSING (review G-04)', async () => {
    const shut = mkdtempSync(join(tmpdir(), 'lcc-shut-'));
    chmodSync(shut, 0o644);
    try {
      for (const run of [() => runGit(['--version'], { cwd: shut }), () => runGitBuffer(['--version'], { cwd: shut })]) {
        const err = await rejection(run());
        expect(err.code).toBe('PERMISSION_DENIED');
        expect(err.message).toBe(`cannot read ${JSON.stringify(shut)}: permission denied`);
      }
    } finally {
      chmodSync(shut, 0o755);
      rmSync(shut, { recursive: true, force: true });
    }
  });

  it('names a working folder that no longer exists instead of GIT_MISSING (review G-04)', async () => {
    const gone = join(tmpdir(), 'lcc-gone-folder-that-does-not-exist');
    const err = await rejection(runGit(['--version'], { cwd: gone }));
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message).toBe(`${JSON.stringify(gone)} is not an analysable clone: the folder does not exist`);
  });

  it('names the subcommand, not a -c value, in GIT_FAILED (review F-15)', async () => {
    const err = await rejection(runGit(['-c', 'mailmap.blob=deadbeef', '-C', '.', 'log', '--no-such-option'], { cwd: repo.dir }));
    expect(err.message).toMatch(/^git log failed: /);
  });

  it('raises GIT_FAILED with the subcommand and first stderr line', async () => {
    const err = await rejection(runGit(['cat-file', '-p', 'HEAD:missing.txt'], { cwd: repo.dir }));
    expect(err.code).toBe('GIT_FAILED');
    expect(err.message).toMatch(/^git cat-file failed: fatal: /);
    expect(err.message.split('\n')).toHaveLength(1);
  });

  it('accepts exit codes the caller allows', async () => {
    expect(await runGit(['config', '--get', 'lcc.absent'], { cwd: repo.dir, okExitCodes: [1] })).toBe('');
  });

  it('does not let a hostile personal configuration reach the child', async () => {
    const home = mkdtempSync(join(tmpdir(), 'lcc-home-'));
    try {
      const hostile = join(home, 'hostile.gitconfig');
      writeFileSync(hostile, '[lcc]\n\thostile = global\n[blame]\n\tignoreRevsFile = nope\n');
      writeFileSync(join(home, '.gitconfig'), '[lcc]\n\thostile = home\n');
      process.env.HOME = home;
      process.env.XDG_CONFIG_HOME = home;
      process.env.GIT_CONFIG_GLOBAL = hostile;
      process.env.GIT_CONFIG_COUNT = '1';
      process.env.GIT_CONFIG_KEY_0 = 'lcc.hostile';
      process.env.GIT_CONFIG_VALUE_0 = 'env';
      process.env.GIT_DIR = '/nonexistent';
      const out = await runGit(['config', '--list'], { cwd: repo.dir });
      expect(out).not.toMatch(/hostile|ignorerevsfile/i);
      expect((await runGit(['rev-parse', '--is-inside-work-tree'], { cwd: repo.dir })).trim()).toBe('true');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});

describe('git/version', () => {
  it('pins the minimum to the newest flag the adapter uses (--no-lazy-fetch, 2.45.0)', () => {
    expect(MIN_GIT_VERSION).toEqual([2, 45, 0]);
  });

  it('parses git --version output', () => {
    expect(parseGitVersion('git version 2.54.0 (Apple Git-157)')).toEqual([2, 54, 0]);
    expect(parseGitVersion('git version 2.45.1.windows.1')).toEqual([2, 45, 1]);
    expect(parseGitVersion('git version 2.46')).toEqual([2, 46, 0]);
    expect(parseGitVersion('nonsense')).toBeUndefined();
  });

  it('compares versions', () => {
    expect(isAtLeast([2, 45, 0], [2, 45, 0])).toBe(true);
    expect(isAtLeast([2, 54, 0], [2, 45, 0])).toBe(true);
    expect(isAtLeast([3, 0, 0], [2, 45, 0])).toBe(true);
    expect(isAtLeast([2, 44, 9], [2, 45, 0])).toBe(false);
    expect(isAtLeast([1, 99, 0], [2, 45, 0])).toBe(false);
  });

  it('raises GIT_TOO_OLD naming found and required versions', async () => {
    const err = await rejection(probeGitVersion(() => Promise.resolve('git version 2.39.5\n')));
    expect(err.code).toBe('GIT_TOO_OLD');
    expect(err.message).toBe('git 2.39.5 is too old; lcc needs git 2.45.0 or newer');
  });

  it('accepts the installed git', async () => {
    await expect(probeGitVersion()).resolves.toBeUndefined();
  });
});

describe('git/pool — createPool', () => {
  it('never runs more than `size` tasks at once and returns every result', async () => {
    const run = createPool(2);
    let active = 0;
    let peak = 0;
    const results = await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        run(async () => {
          active += 1;
          peak = Math.max(peak, active);
          await new Promise((r) => setTimeout(r, 5));
          active -= 1;
          return n * 10;
        }),
      ),
    );
    expect(results).toEqual([10, 20, 30, 40, 50]);
    expect(peak).toBe(2);
  });

  it('propagates a failure without blocking later tasks', async () => {
    const run = createPool(1);
    const failed = run(() => Promise.reject(new Error('boom')));
    const later = run(() => Promise.resolve('ok'));
    await expect(failed).rejects.toThrow('boom');
    await expect(later).resolves.toBe('ok');
  });
});
