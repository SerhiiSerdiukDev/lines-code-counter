import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliEntry } from '../helpers/buildCli.js';
import { snapshotRepoState } from '../helpers/repoState.js';
import { createTempRepo, type TempRepo } from '../helpers/tempRepo.js';

const ada = { name: 'Test User', email: 'tu@example.test' };
const bob = { name: 'Other User', email: 'other@example.test' };

describe('lcc end to end (built CLI)', () => {
  let repo: TempRepo;
  let out: string;

  beforeAll(() => {
    repo = createTempRepo();
    mkdirSync(join(repo.dir, 'src'));
    repo.commit({ 'src/a.ts': 'a\nb\n', 'README.md': '# r\n' }, { author: ada, date: '2023-11-15T12:00:00Z', message: 'one' });
    repo.commit({ 'src/b.ts': 'x\ny\nz\n', 'package-lock.json': '{}\n' }, { author: bob, date: '2024-01-20T12:00:00Z', message: 'two' });
    repo.commit({ 'src/a.ts': 'a\nB\n' }, { author: bob, date: '2024-03-02T12:00:00Z', message: 'three' });
    out = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-cli-out-')));
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(out, { recursive: true, force: true });
  });

  const lcc = (args: string[], env: NodeJS.ProcessEnv = process.env, cwd = out) =>
    spawnSync(process.execPath, [cliEntry, ...args], { cwd, env, encoding: 'utf8' });

  it('writes the report in the current folder and prints its absolute path (AC-01)', () => {
    const res = lcc([repo.dir]);
    expect(res.stderr).toBe('lcc: report written\n');
    expect(res.status).toBe(0);
    const name = readdirSync(out).find((f) => f.endsWith('-lcc.html')) ?? '';
    expect(res.stdout).toBe(`${join(out, name)}\n`);
    const html = readFileSync(join(out, name), 'utf8');
    expect(html).toContain('<section id="by-file-type">');
    expect(html).toContain('<canvas id="chart-line"');
    expect(html).toContain('<canvas id="chart-stacked"');
    const data = JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '') as {
      views: { monthlyFileType: { periods: string[]; totals: number[] } };
    };
    expect(data.views.monthlyFileType.periods).toEqual(['2023-11', '2023-12', '2024-01', '2024-02', '2024-03']);
    expect(data.views.monthlyFileType.totals).toEqual([3, 3, 6, 6, 6]); // package-lock.json is noise
  });

  it('replaces the existing report and says so (AC-02)', () => {
    const target = join(out, 'fixed.html');
    expect(lcc(['-o', target, repo.dir]).stderr).toBe('lcc: report written\n');
    const res = lcc(['-o', target, repo.dir]);
    expect(res.status).toBe(0);
    expect(res.stderr).toBe('lcc: report written, replaced the existing file\n');
    expect(res.stdout).toBe(`${target}\n`);
  });

  it('analyses the whole repository from a subfolder and names its root (AC-17b)', () => {
    const target = join(out, 'sub.html');
    const res = lcc(['-o', target, join(repo.dir, 'src')]);
    expect(res.status).toBe(0);
    expect(readFileSync(target, 'utf8')).toContain(realpathSync(repo.dir));
  });

  it('prints per-phase timings with --verbose', () => {
    const res = lcc(['--verbose', '-o', join(out, 'v.html'), repo.dir]);
    expect(res.status).toBe(0);
    for (const phase of ['reading history', 'resolving authors', 'sampling', 'rendering']) {
      expect(res.stderr).toMatch(new RegExp(`^lcc: timing ${phase} \\d+ ms$`, 'm'));
    }
  });

  it('stops with exit 6 when git is not on PATH (AC-20)', () => {
    const res = lcc(['-o', join(out, 'nogit.html'), repo.dir], { ...process.env, PATH: '/nonexistent-lcc' });
    expect(res.status).toBe(6);
    expect(res.stdout).toBe('');
    expect(res.stderr).toBe('lcc: git was not found on PATH; install git and make sure the git command is reachable\n');
    expect(existsSync(join(out, 'nogit.html'))).toBe(false);
  });

  it('stops with PERMISSION_DENIED (exit 11) when the OS temp folder cannot be used (review H-07)', () => {
    const missing = join(out, 'no-such-tmp');
    const res = lcc(['-o', join(out, 'notmp.html'), repo.dir], { ...process.env, TMPDIR: missing });
    expect(res.stderr).toMatch(new RegExp(`^lcc: cannot write ${JSON.stringify(missing).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}: [^\n]+\n$`));
    expect(res.status).toBe(11);
    expect(res.stdout).toBe('');
    expect(existsSync(join(out, 'notmp.html'))).toBe(false);
  });

  it.skipIf(process.getuid?.() === 0)('stops with PERMISSION_DENIED when the OS temp folder is not writable (review H-07; skipped as root)', () => {
    const locked = join(out, 'locked-tmp');
    mkdirSync(locked, { mode: 0o555 });
    try {
      const res = lcc(['-o', join(out, 'lockedtmp.html'), repo.dir], { ...process.env, TMPDIR: locked });
      expect(res.stderr).toMatch(/^lcc: cannot write "[^\n]*locked-tmp": permission denied\n$/);
      expect(res.status).toBe(11);
      expect(existsSync(join(out, 'lockedtmp.html'))).toBe(false);
    } finally {
      chmodSync(locked, 0o755);
    }
  });

  it('refuses to write into the analysed repository and writes no report anywhere (AC-02c)', () => {
    const before = snapshotRepoState(repo.dir);
    const outBefore = readdirSync(out);
    const res = lcc([repo.dir], process.env, repo.dir);
    expect(res.status).toBe(10);
    expect(res.stderr).toMatch(/^lcc: ".*" is inside the analysed repository ".*"; lcc never writes into it\. Choose a location outside it with --output\n$/);
    expect(res.stdout).toBe('');
    expect(existsSync(join(repo.dir, `${basename(repo.dir)}-lcc.html`))).toBe(false);
    expect(snapshotRepoState(repo.dir)).toEqual(before);
    expect(readdirSync(out)).toEqual(outBefore);
  });

  it('leaves no temporary folder behind, after success and after a failure mid-run (review G-05)', () => {
    const tmp = mkdtempSync(join(out, 'tmp-'));
    const env = { ...process.env, TMPDIR: tmp };
    const ok = lcc(['-o', join(out, 't.html'), repo.dir], env);
    expect(ok.status).toBe(0);
    expect(readdirSync(tmp)).toEqual([]);

    // A repository missing one blob fails during the walk, after the run's temporary folders exist.
    const broken = createTempRepo();
    broken.commit({ 'a.ts': 'a\n' }, { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' });
    broken.commit({ 'b.ts': 'b\n' }, { author: bob, date: '2024-02-10T00:00:00Z', message: 'two' });
    const blob = broken.git(['rev-parse', 'HEAD:b.ts']);
    unlinkSync(join(broken.dir, '.git', 'objects', blob.slice(0, 2), blob.slice(2)));
    const failed = lcc(['-o', join(out, 'f.html'), broken.dir], env);
    broken.cleanup();
    expect(failed.status).toBe(12);
    expect(failed.stderr.trimEnd().split('\n')).toHaveLength(1);
    expect(readdirSync(tmp)).toEqual([]);
    rmSync(tmp, { recursive: true, force: true });
  });
});
