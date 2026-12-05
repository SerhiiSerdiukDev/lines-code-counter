import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliEntry } from '../../helpers/buildCli.js';
import { snapshotRepoState } from '../../helpers/repoState.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const isRoot = process.getuid?.() === 0;
const ada = { name: 'Test User', email: 'tu@example.test' };

interface Result {
  status: number | null;
  stdout: string;
  stderr: string;
}

function lccIn(cwd: string, args: string[]): Result {
  return spawnSync(process.execPath, [cliEntry, ...args], { cwd, encoding: 'utf8' });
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
  function check(args: string[], expectStatus: number, stderr: RegExp, cwd = work): Result {
    writeFileSync(report(), EXISTING);
    const before = snapshotRepoState(repo.dir);
    const res = lccIn(cwd, args);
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

  it('bad ignore pattern (exit 4)', () => {
    check(['-o', report(), '--ignore', '!keep.ts', repo.dir], 4, /^lcc: ignore pattern "!keep\.ts" from the command line is not accepted/);
  });

  it('alias conflict (exit 5)', () => {
    const config = join(work, 'conflict.json');
    writeFileSync(config, JSON.stringify({ aliases: [{ name: 'A', emails: ['x@example.test'] }, { name: 'B', emails: ['X@example.test'] }] }));
    check(['-o', report(), '-c', config, repo.dir], 5, /^lcc: alias list in ".*" maps "x@example\.test" to two people/);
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

describe('the report is offline and injection-proof (AC-01, AC-16b)', () => {
  // git keeps no < or > in an author name and no > in an address, so a hostile identity carries
  // what survives (& " ' > U+2028 in the name, < in the address); full markup arrives through paths.
  const NAME = `Evil & "Co" 'x' >gt\u2028end`;
  const EMAIL = 'evil<img src=x onerror=window.pwned=3@example.test';
  const MESSAGE = '</script><script>window.pwned=4</script>';
  const ROOT_TAIL = 'x</script><script>window.pwned=1</script>';
  const EXT = '.<img src=x onerror=alert(2)>';
  let origin: TempRepo;
  let work: string;
  let html: string;
  let markup: string;

  beforeAll(() => {
    origin = createTempRepo();
    writeFileSync(join(origin.dir, 'a.ts'), 'x\ny\n');
    writeFileSync(join(origin.dir, `b${EXT}`), 'z\n');
    origin.git(['add', '-A']);
    const tree = origin.git(['write-tree']);
    const body = `tree ${tree}\nauthor ${NAME} <${EMAIL}> 1704844800 +0000\ncommitter Test User <tu@example.test> 1704844800 +0000\n\n${MESSAGE}\n`;
    const sha = execFileSync('git', ['hash-object', '-t', 'commit', '-w', '--literally', '--stdin'], { cwd: origin.dir, input: body, encoding: 'utf8' }).trim();
    origin.git(['update-ref', 'refs/heads/main', sha]);
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-inject-')));
    const root = join(work, ROOT_TAIL);
    execFileSync('git', ['clone', '--quiet', origin.dir, root], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    const res = lccIn(work, ['-o', join(work, 'r.html'), root]);
    expect(res.stderr).toBe('lcc: report written\n');
    html = readFileSync(join(work, 'r.html'), 'utf8');
    markup = html.replace(/(<script[^>]*>)[\s\S]*?(<\/script>)/g, '$1$2');
  });
  afterAll(() => {
    origin.cleanup();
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
