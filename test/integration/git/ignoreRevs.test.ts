import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliEntry } from '../../helpers/buildCli.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const ada = { name: 'Test User', email: 'tu@example.test' };
const bob = { name: 'Other User', email: 'other@example.test' };
const IGNORE_FILE = '.git-blame-ignore-revs';

/** blame.ignoreRevsFile is read from committed history only (AC-21, AC-01, review F-10). */
describe('blame.ignoreRevsFile pinned to HEAD', () => {
  let repo: TempRepo;
  let work: string;
  let reformat: string;

  const lcc = (out: string): { status: number | null; stderr: string; html: string } => {
    const res = spawnSync(process.execPath, [cliEntry, '-o', join(work, out), repo.dir], { cwd: work, encoding: 'utf8' });
    const html = res.status === 0 ? readFileSync(join(work, out), 'utf8') : '';
    return { status: res.status, stderr: res.stderr, html };
  };

  beforeAll(() => {
    repo = createTempRepo();
    repo.commit({ 'a.ts': 'one\ntwo\nthree\n' }, { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' });
    reformat = repo.commit({ 'a.ts': 'one\n  two\nthree\n' }, { author: bob, date: '2024-02-10T00:00:00Z', message: 'reformat' });
    repo.git(['config', 'blame.ignoreRevsFile', IGNORE_FILE]);
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-ignorerevs-')));
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  it('runs when the configured file exists neither at HEAD nor on disk', () => {
    const res = lcc('missing.html');
    expect(res.stderr).toBe('lcc: report written\n');
    expect(res.status).toBe(0);
  });

  it('uses HEAD\'s committed list and ignores an uncommitted edit to it', () => {
    repo.commit({ [IGNORE_FILE]: `${reformat}\n` }, { author: ada, date: '2024-03-10T00:00:00Z', message: 'ignore the reformat' });
    const clean = lcc('clean.html');
    expect(clean.status).toBe(0);
    // The committed list moves the reformatted line back to its earlier author.
    const data = JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(clean.html)?.[1] ?? '') as {
      views: { monthlyAuthor: { series: { key: string; values: number[] }[] } };
    };
    expect(data.views.monthlyAuthor.series.find((s) => s.key === 'other@example.test')?.values.at(-1) ?? 0).toBe(0);

    writeFileSync(join(repo.dir, IGNORE_FILE), '');
    expect(lcc('dirty.html').html).toBe(clean.html);
    unlinkSync(join(repo.dir, IGNORE_FILE));
    expect(lcc('deleted.html').html).toBe(clean.html);
    repo.git(['checkout', '--quiet', '--', IGNORE_FILE]);
  });
});

const carl = { name: 'Third User', email: 'third@example.test' };
/** A committed file whose name reads as pathspec magic (review H-01). */
const MAGIC_NAME = ':(attr)revs';

interface Run {
  status: number | null;
  stderr: string;
  html: string;
  temps: string[];
}

/** Runs the built CLI with a private TMPDIR and reports what it left there (review G-05). */
function lccPrivate(dir: string, work: string, out: string): Run {
  const tmp = mkdtempSync(join(work, 'tmp-'));
  try {
    const res = spawnSync(process.execPath, [cliEntry, '-o', join(work, out), dir], {
      cwd: work,
      encoding: 'utf8',
      env: { ...process.env, TMPDIR: tmp },
    });
    const html = res.status === 0 ? readFileSync(join(work, out), 'utf8') : '';
    return { status: res.status, stderr: res.stderr, html, temps: readdirSync(tmp) };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function lastLines(html: string): Map<string, number> {
  const data = JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '') as {
    views: { monthlyAuthor: { series: { key: string; values: number[] }[] } };
  };
  return new Map(data.views.monthlyAuthor.series.map((s) => [s.key, s.values.at(-1) ?? 0]));
}

/**
 * Every configured file counts, an empty value is a no-op as in git's real behaviour, a symlink
 * resolves in HEAD at any path part, and names are literal (review G-02, H-01, H-02, H-04).
 */
describe('blame.ignoreRevsFile: several values and a committed symlink', () => {
  let repo: TempRepo;
  let work: string;
  let r1: string;
  let r2: string;

  beforeAll(() => {
    repo = createTempRepo();
    repo.commit({ 'a.ts': 'one\ntwo\nthree\n' }, { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' });
    r1 = repo.commit({ 'a.ts': 'one\n  two\nthree\n' }, { author: bob, date: '2024-02-10T00:00:00Z', message: 'reformat two' });
    r2 = repo.commit({ 'a.ts': 'one\n  two\n  three\n' }, { author: carl, date: '2024-03-10T00:00:00Z', message: 'reformat three' });
    mkdirSync(join(repo.dir, 'ci'));
    writeFileSync(join(repo.dir, 'ci', 'revs-two'), `${r1}\n`);
    writeFileSync(join(repo.dir, 'ci', 'revs-three'), `${r2}\n`);
    symlinkSync('ci/revs-two', join(repo.dir, IGNORE_FILE));
    symlinkSync('ci', join(repo.dir, 'cidir'));
    writeFileSync(join(repo.dir, MAGIC_NAME), `${r1}\n`);
    repo.git(['add', '-A']);
    repo.commit({}, { author: ada, date: '2024-04-10T00:00:00Z', message: 'ignore lists' });
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-ignorerevs-multi-')));
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });
  const setValues = (...values: string[]): void => {
    try {
      repo.git(['config', '--unset-all', 'blame.ignoreRevsFile']);
    } catch {
      // not set yet
    }
    for (const v of values) repo.git(['config', '--add', 'blame.ignoreRevsFile', v]);
  };

  it('applies every configured file, in order', () => {
    setValues('ci/revs-two', 'ci/revs-three');
    const res = lccPrivate(repo.dir, work, 'both.html');
    expect(res.stderr).toBe('lcc: report written\n');
    const last = lastLines(res.html);
    expect(last.get('other@example.test') ?? 0).toBe(0);
    expect(last.get('third@example.test') ?? 0).toBe(0);
    expect(res.temps).toEqual([]);
  });

  it('skips an empty value and still applies every other file, as git blame does (review H-02)', () => {
    setValues('ci/revs-two', '', 'ci/revs-three');
    const res = lccPrivate(repo.dir, work, 'empty.html');
    expect(res.stderr).toBe('lcc: report written\n');
    const last = lastLines(res.html);
    expect(last.get('other@example.test') ?? 0).toBe(0);
    expect(last.get('third@example.test') ?? 0).toBe(0);
    setValues('ci/revs-two', '');
    expect(lastLines(lccPrivate(repo.dir, work, 'empty-last.html').html).get('other@example.test') ?? 0).toBe(0);
  });

  it('strips a leading :(optional) as git does for path values (review H-01)', () => {
    setValues(':(optional)ci/revs-two');
    const res = lccPrivate(repo.dir, work, 'optional.html');
    expect(res.stderr).toBe('lcc: report written\n');
    expect(res.status).toBe(0);
    expect(lastLines(res.html).get('other@example.test') ?? 0).toBe(0);
  });

  it('reads a name that looks like pathspec magic literally (review H-01)', () => {
    setValues(MAGIC_NAME);
    const res = lccPrivate(repo.dir, work, 'magic.html');
    expect(res.stderr).toBe('lcc: report written\n');
    expect(res.status).toBe(0);
    expect(lastLines(res.html).get('other@example.test') ?? 0).toBe(0);
    setValues(':(bogus)nothing-here');
    const bogus = lccPrivate(repo.dir, work, 'bogus.html');
    expect(bogus.stderr).toBe('lcc: report written\n');
    expect(bogus.status).toBe(0);
  });

  it('follows a committed symlink in a folder part of the path (review H-04)', () => {
    setValues('cidir/revs-two');
    const res = lccPrivate(repo.dir, work, 'folder-link.html');
    expect(res.stderr).toBe('lcc: report written\n');
    expect(lastLines(res.html).get('other@example.test') ?? 0).toBe(0);
    setValues('cidir/../ci/revs-three');
    expect(lastLines(lccPrivate(repo.dir, work, 'folder-link-up.html').html).get('third@example.test') ?? 0).toBe(0);
  });

  it('follows a committed symlink inside HEAD instead of failing every blame', () => {
    setValues(IGNORE_FILE);
    const res = lccPrivate(repo.dir, work, 'link.html');
    expect(res.stderr).toBe('lcc: report written\n');
    expect(res.status).toBe(0);
    expect(lastLines(res.html).get('other@example.test') ?? 0).toBe(0);
    expect(res.temps).toEqual([]);
  });
});

/** A failing pin is settled before the walk: one line, exit 12, nothing left in TMPDIR (review G-05). */
describe('blame.ignoreRevsFile: a pin that cannot be read', () => {
  it('stops with GIT_FAILED at HEAD and leaves no temporary folder', () => {
    const repo = createTempRepo();
    const work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-ignorerevs-fail-')));
    try {
      repo.commit({ 'a.ts': 'one\n' }, { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' });
      const head = repo.commit({ [IGNORE_FILE]: '0000000000000000000000000000000000000000\n' }, { author: ada, date: '2024-02-10T00:00:00Z', message: 'list' });
      repo.git(['config', 'blame.ignoreRevsFile', IGNORE_FILE]);
      const blob = repo.git(['rev-parse', `HEAD:${IGNORE_FILE}`]);
      unlinkSync(join(repo.dir, '.git', 'objects', blob.slice(0, 2), blob.slice(2)));
      const res = lccPrivate(repo.dir, work, 'fail.html');
      expect(res.stderr).toMatch(new RegExp(`^lcc: git cat-file failed at 2024-02 \\(${head.slice(0, 12)}\\): [^\\n]+\\n$`));
      expect(res.status).toBe(12);
      expect(res.temps).toEqual([]);
    } finally {
      repo.cleanup();
      rmSync(work, { recursive: true, force: true });
    }
  });
});
