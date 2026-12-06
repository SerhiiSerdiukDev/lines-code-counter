import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliEntry } from '../../helpers/buildCli.js';
import { buildInjectionClone, INJECTION } from '../../helpers/fixtures.js';
import { createGitShim, historyQueries } from '../../helpers/gitShim.js';
import { snapshotRepoState, snapshotTree } from '../../helpers/repoState.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const isRoot = process.getuid?.() === 0;
const ada = { name: 'Test User', email: 'tu@example.test' };

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
}

function lccIn(cwd: string, args: string[], env: NodeJS.ProcessEnv = process.env): Result {
  return spawnSync(process.execPath, [cliEntry, ...args], { cwd, encoding: 'utf8', env });
}

const tempsIn = (dir: string): string[] => readdirSync(dir).filter((f) => f.endsWith('.tmp'));

describe('read-only to the analysed repository on every path (AC-21, AC-02b)', () => {
  let repo: TempRepo;
  let work: string;
  const report = (): string => join(work, 'report.html');
  const EXISTING = '<!-- an earlier report: must survive every failed run -->\n';

  beforeAll(() => {
    repo = createTempRepo();
    repo.commit({ 'a.ts': 'one\ntwo\n', 'b.md': '# b\n' }, { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' });
    repo.commit({ 'old.ts': 'gone soon\n' }, { author: ada, date: '2024-02-10T00:00:00Z', message: 'two' });
    repo.git(['rm', '--quiet', 'old.ts']);
    repo.commit({ 'a.ts': 'one\nTWO\nthree\n' }, { author: ada, date: '2024-03-10T00:00:00Z', message: 'three' });
    // Uncommitted state: a modified tracked file, a staged file, an untracked and an ignored one.
    writeFileSync(join(repo.dir, 'a.ts'), 'dirty edit\n');
    writeFileSync(join(repo.dir, 'staged.ts'), 'staged\n');
    repo.git(['add', 'staged.ts']);
    writeFileSync(join(repo.dir, '.gitignore'), 'ignored.log\n');
    writeFileSync(join(repo.dir, 'untracked.ts'), 'untracked\n');
    writeFileSync(join(repo.dir, 'ignored.log'), 'ignored\n');
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-safety-')));
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  /** Runs lcc and proves the repository is unchanged; for failures, that the old report survives. */
  function check(args: string[], expectStatus: number, stderr: RegExp, cwd = work, env: NodeJS.ProcessEnv = process.env): Result {
    writeFileSync(report(), EXISTING);
    const before = snapshotRepoState(repo.dir);
    const res = lccIn(cwd, args, env);
    expect(res.stderr).toMatch(stderr);
    expect(res.status).toBe(expectStatus);
    expect(snapshotRepoState(repo.dir)).toEqual(before);
    if (expectStatus !== 0) {
      expect(res.stdout).toBe('');
      expect(res.stderr.trimEnd().split('\n')).toHaveLength(1);
      expect(readFileSync(report(), 'utf8')).toBe(EXISTING);
    }
    expect(tempsIn(work)).toEqual([]);
    expect(tempsIn(repo.dir)).toEqual([]);
    return res;
  }

  it('success: report written, repository unchanged', () => {
    check(['-o', report(), repo.dir], 0, /^lcc: report written, replaced the existing file\n$/);
    expect(readFileSync(report(), 'utf8')).not.toBe(EXISTING);
  });

  it('bad ignore pattern (exit 4), with no git history query (review H-09)', () => {
    const shim = createGitShim(mkdtempSync(join(work, 'shim-')));
    check(
      ['-o', report(), '--ignore', '!keep.ts', repo.dir],
      4,
      /^lcc: ignore pattern "!keep\.ts" from the command line is not accepted: re-including files with a leading ! is not supported\n$/,
      work,
      shim.env,
    );
    expect(historyQueries(shim.calls())).toEqual([]);
  });

  it('alias conflict (exit 5), with no git history query (review H-09)', () => {
    const config = join(work, 'conflict.json');
    writeFileSync(config, JSON.stringify({ aliases: [{ name: 'A', emails: ['x@example.test'] }, { name: 'B', emails: ['X@example.test'] }] }));
    const shim = createGitShim(mkdtempSync(join(work, 'shim-')));
    check(
      ['-o', report(), '-c', config, repo.dir],
      5,
      /^lcc: alias list in ".*conflict\.json" maps "x@example\.test" to two people: "A" \(aliases\[0\]\) and "B" \(aliases\[1\]\)\n$/,
      work,
      shim.env,
    );
    expect(historyQueries(shim.calls())).toEqual([]);
  });

  it('output inside the repository (exit 10)', () => {
    check(['-o', join(repo.dir, 'r.html'), repo.dir], 10, /is inside the analysed repository/);
    expect(existsSync(join(repo.dir, 'r.html'))).toBe(false);
  });

  it.skipIf(isRoot)('unwritable output folder (exit 11) names the folder (AC-19)', () => {
    const locked = join(work, 'locked');
    mkdirSync(locked, { recursive: true });
    chmodSync(locked, 0o000);
    try {
      const res = check(['-o', join(locked, 'r.html'), repo.dir], 11, /^lcc: cannot write ".*locked": permission denied\n$/);
      expect(res.stderr).toContain(JSON.stringify(locked));
    } finally {
      chmodSync(locked, 0o755);
    }
  });

  it('a missing object fails mid-analysis with exit 12 and touches nothing', () => {
    const blob = repo.git(['rev-parse', 'HEAD~1:old.ts']);
    const loose = join(repo.dir, '.git', 'objects', blob.slice(0, 2), blob.slice(2));
    chmodSync(loose, 0o644);
    unlinkSync(loose);
    check(['-o', report(), repo.dir], 12, /^lcc: git .* failed at 2024-02 \([0-9a-f]{12}\)/);
  });
});

describe('every US-08 stop on the built CLI: one line, no report, target untouched (AC-17, AC-18, AC-19, AC-21, AC-22)', () => {
  let origin: TempRepo;
  let work: string;
  const report = (): string => join(work, 'report.html');
  const EXISTING = '<!-- an earlier report -->\n';
  const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const git = (cwd: string, args: string[]) => spawnSync('git', args, { cwd, env: gitEnv, encoding: 'utf8' });

  beforeAll(() => {
    origin = createTempRepo();
    origin.commit({ 'a.ts': 'one\n' }, { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' });
    origin.commit({ 'b.ts': 'two\n' }, { author: ada, date: '2024-02-10T00:00:00Z', message: 'two' });
    origin.git(['config', 'uploadpack.allowFilter', 'true']);
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-stops-')));
  });
  afterAll(() => {
    origin.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  /** Runs lcc on `target` and proves the stop: exit code, one stderr line, old report kept, target unchanged. */
  function stop(target: string, extra: string[], status: number, stderr: RegExp, env: NodeJS.ProcessEnv = process.env): void {
    writeFileSync(report(), EXISTING);
    const before = snapshotTree(target);
    const res = lccIn(work, ['-o', report(), ...extra, target], env);
    expect(res.stderr).toMatch(stderr);
    expect(res.stderr.trimEnd().split('\n')).toHaveLength(1);
    expect(res.status).toBe(status);
    expect(res.stdout).toBe('');
    expect(readFileSync(report(), 'utf8')).toBe(EXISTING);
    expect(tempsIn(work)).toEqual([]);
    expect(snapshotTree(target)).toEqual(before);
  }

  it('an invalid configuration file (exit 3), with no git history query (review H-09)', () => {
    const config = join(work, 'bad.json');
    writeFileSync(config, '{"bogus": 1}');
    const shim = createGitShim(mkdtempSync(join(work, 'shim-')));
    stop(origin.dir, ['-c', config], 3, /^lcc: configuration file ".*bad\.json": unknown key "bogus"\n$/, shim.env);
    expect(historyQueries(shim.calls())).toEqual([]);
  });

  it('a git below the supported minimum (exit 7), before any repository check (review H-09)', () => {
    const shim = createGitShim(mkdtempSync(join(work, 'shim-')), { version: 'git version 2.20.1' });
    stop(origin.dir, [], 7, /^lcc: git 2\.20\.1 is too old; lcc needs git \d+\.\d+(\.\d+)? or newer\n$/, shim.env);
    expect(shim.calls()).toEqual(['--version']);
  });

  it('a missing folder (exit 8)', () => {
    const missing = join(work, 'nope');
    writeFileSync(report(), EXISTING);
    const res = lccIn(work, ['-o', report(), missing]);
    expect(res.stderr).toMatch(/^lcc: ".*nope" is not an analysable clone: the folder does not exist\n$/);
    expect(res.status).toBe(8);
    expect(res.stdout).toBe('');
    expect(readFileSync(report(), 'utf8')).toBe(EXISTING);
    expect(existsSync(missing)).toBe(false);
    expect(tempsIn(work)).toEqual([]);
  });

  it('a plain folder, a bare repository and a repository with no commits (exit 8)', () => {
    const plain = join(work, 'plain');
    mkdirSync(plain);
    writeFileSync(join(plain, 'x.ts'), 'x\n');
    stop(plain, [], 8, /^lcc: ".*plain" is not an analysable clone: it is not inside a git repository\n$/);
    const bare = join(work, 'bare.git');
    git(work, ['clone', '--quiet', '--bare', origin.dir, bare]);
    stop(bare, [], 8, /is not an analysable clone: it is a bare repository with no checked-out files\n$/);
    const empty = join(work, 'empty');
    git(work, ['init', '--quiet', empty]);
    stop(empty, [], 8, /is not an analysable clone: the repository has no commits\n$/);
  });

  it('a shallow clone and a partial clone, with nothing fetched (exit 9)', () => {
    const shallow = join(work, 'shallow');
    git(work, ['clone', '--quiet', '--depth', '1', `file://${origin.dir}`, shallow]);
    stop(shallow, [], 9, /is a shallow clone; lcc needs the complete history.*git fetch --unshallow/);
    const partial = join(work, 'partial');
    git(work, ['clone', '--quiet', '--filter=blob:none', `file://${origin.dir}`, partial]);
    stop(partial, [], 9, /is a partial clone; lcc needs the complete history.*without --filter/);
  });

  it.skipIf(isRoot)('a repository folder that cannot be entered, and unreadable objects (exit 11) name the location (review G-04, G-07)', () => {
    const shut = join(work, 'shut');
    git(work, ['clone', '--quiet', origin.dir, shut]);
    for (const target of [shut, join(shut, '.git', 'objects')]) {
      const before = snapshotTree(shut);
      writeFileSync(report(), EXISTING);
      chmodSync(target, target === shut ? 0o644 : 0o000);
      let res: Result;
      try {
        res = lccIn(work, ['-o', report(), shut]);
      } finally {
        chmodSync(target, 0o755);
      }
      expect(res.stderr).toBe(`lcc: cannot read ${JSON.stringify(target)}: permission denied\n`);
      expect(res.status).toBe(11);
      expect(readFileSync(report(), 'utf8')).toBe(EXISTING);
      expect(snapshotTree(shut)).toEqual(before);
    }
  });

  it.skipIf(isRoot)('an unreadable repository (exit 11) names what cannot be read', () => {
    const locked = join(work, 'locked');
    git(work, ['clone', '--quiet', origin.dir, locked]);
    const before = snapshotTree(locked);
    writeFileSync(report(), EXISTING);
    chmodSync(join(locked, '.git'), 0o000);
    let res: Result;
    try {
      res = lccIn(work, ['-o', report(), locked]);
    } finally {
      chmodSync(join(locked, '.git'), 0o755);
    }
    expect(res.stderr).toBe(`lcc: cannot read ${JSON.stringify(join(locked, '.git'))}: permission denied\n`);
    expect(res.status).toBe(11);
    expect(readFileSync(report(), 'utf8')).toBe(EXISTING);
    expect(snapshotTree(locked)).toEqual(before);
  });
});

describe('the report is offline and injection-proof (AC-01, AC-16b)', () => {
  const { name: NAME, ext: EXT } = INJECTION;
  let work: string;
  let cleanupOrigin: () => void;
  let html: string;
  let markup: string;

  beforeAll(() => {
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-inject-')));
    const fixture = buildInjectionClone(work);
    cleanupOrigin = fixture.cleanup;
    const res = lccIn(work, ['-o', join(work, 'r.html'), fixture.root]);
    expect(res.stderr).toBe('lcc: report written\n');
    html = readFileSync(join(work, 'r.html'), 'utf8');
    markup = html.replace(/(<script[^>]*>)[\s\S]*?(<\/script>)/g, '$1$2');
  });
  afterAll(() => {
    cleanupOrigin();
    rmSync(work, { recursive: true, force: true });
  });

  it('references no external resource and pins a default-src none CSP', () => {
    expect(markup).toMatch(/<meta http-equiv="Content-Security-Policy" content="default-src 'none';/);
    expect(markup).not.toMatch(/<[a-z]+[^>]*\s(src|href)\s*=/i);
    expect(markup).not.toMatch(/url\(|@import/i);
    // The only URLs anywhere are the kept license banners of the inlined Chart.js bundle.
    expect(html.replace(/\/\*![\s\S]*?\*\//g, '')).not.toMatch(/https?:\/\//i);
  });

  it('shows hostile author, address, file type and path as literal text', () => {
    expect(markup).toContain('Evil &amp; &quot;Co&quot; &#39;x&#39; &gt;gt');
    expect(markup).toContain('evil&lt;img src=x onerror=window.pwned=3@example.test');
    expect(markup).toContain('.&lt;img src=x onerror=alert(2)&gt;');
    expect(markup).toContain('x&lt;/script&gt;&lt;script&gt;window.pwned=1&lt;/script&gt;');
    expect(markup).not.toMatch(/<img|<b>|window\.pwned=1<\/script>/);
    expect(html.match(/<script/g)).toHaveLength(3);
    expect(html.match(/<\/script>/g)).toHaveLength(3);
  });

  it('escapes the hostile values inside the JSON data block', () => {
    const block = /<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '';
    expect(block).toContain('\\u003cimg src=x onerror=alert(2)\\u003e');
    expect(block).toContain('\\u0026');
    expect(block).toContain('\\u2028end');
    expect(block).not.toContain('\u2028');
    const data = JSON.parse(block) as { views: { monthlyAuthor: { series: { label: string }[] }; monthlyFileType: { series: { label: string }[] } } };
    expect(data.views.monthlyAuthor.series.map((s) => s.label)).toContain(NAME);
    expect(data.views.monthlyFileType.series.map((s) => s.label)).toContain(EXT);
  });

  it('never includes the commit message', () => {
    expect(html).not.toContain('window.pwned=4');
  });
});
