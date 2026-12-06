import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { binaryPaths, createShadowGitDir, type ShadowGitDir } from '../../../src/git/binary.js';
import { createEmptyWorkTree, removeEmptyWorkTree } from '../../../src/git/tempDir.js';
import { cliEntry } from '../../helpers/buildCli.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const ada = { name: 'Test User', email: 'tu@example.test' };

/** Only committed .gitattributes affect binary judgement (sad.md §8 Counted entries, review G-06). */
describe('git/binary — repository-local attribute sources are shut out', () => {
  let repo: TempRepo;
  let work: string;
  let empty: string;
  let shadow: ShadowGitDir;
  let head: string;
  let baseline: string;

  const lcc = (out: string): string => {
    const res = spawnSync(process.execPath, [cliEntry, '-o', join(work, out), repo.dir], { cwd: work, encoding: 'utf8' });
    expect(res.stderr).toBe('lcc: report written\n');
    return readFileSync(join(work, out), 'utf8');
  };

  beforeAll(async () => {
    repo = createTempRepo();
    repo.commit({ 'a.ts': 'one\ntwo\n', 'b.md': '# b\n' }, { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' });
    head = repo.commit({ 'a.ts': 'one\ntwo\nthree\n' }, { author: ada, date: '2024-02-10T00:00:00Z', message: 'two' });
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-binary-')));
    empty = createEmptyWorkTree();
    shadow = await createShadowGitDir(repo.dir, join(repo.dir, '.git'), empty);
    baseline = lcc('baseline.html');
  });
  afterAll(() => {
    repo.cleanup();
    removeEmptyWorkTree(empty);
    rmSync(work, { recursive: true, force: true });
  });

  it('ignores .git/info/attributes', async () => {
    const info = join(repo.dir, '.git', 'info');
    mkdirSync(info, { recursive: true });
    writeFileSync(join(info, 'attributes'), '*.ts binary\n*.md binary\n');
    try {
      expect([...(await binaryPaths(repo.dir, head, undefined, shadow))]).toEqual([]);
      expect(lcc('info.html')).toBe(baseline);
    } finally {
      unlinkSync(join(info, 'attributes'));
    }
  });

  it('ignores a core.attributesFile set in the repository configuration', async () => {
    const file = join(work, 'local.gitattributes');
    writeFileSync(file, '*.ts binary\n*.md binary\n');
    repo.git(['config', 'core.attributesFile', file]);
    try {
      expect([...(await binaryPaths(repo.dir, head, undefined, shadow))]).toEqual([]);
      expect(lcc('local.html')).toBe(baseline);
    } finally {
      repo.git(['config', '--unset', 'core.attributesFile']);
    }
  });

  it('still honours the committed .gitattributes at the sample point', async () => {
    const sha = repo.commit({ '.gitattributes': '*.md binary\n' }, { author: ada, date: '2024-03-10T00:00:00Z', message: 'attrs' });
    expect([...(await binaryPaths(repo.dir, sha, undefined, shadow))]).toEqual(['b.md']);
  });
});

function lastTotal(html: string): number {
  const data = JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '') as {
    views: { monthlyAuthor: { series: { values: number[] }[] } };
  };
  return data.views.monthlyAuthor.series.reduce((sum, s) => sum + (s.values.at(-1) ?? 0), 0);
}

/**
 * Only the attribute sources are shut out: the repository's local core.bigFileThreshold and
 * diff.<driver>.binary still decide, as `git diff --numstat` in the repository does (review H-03).
 */
describe('git/binary — repository-local binary keys still apply', () => {
  let repo: TempRepo;
  let work: string;
  let head: string;

  const lcc = (out: string): string => {
    const res = spawnSync(process.execPath, [cliEntry, '-o', join(work, out), repo.dir], { cwd: work, encoding: 'utf8' });
    expect(res.stderr).toBe('lcc: report written\n');
    return readFileSync(join(work, out), 'utf8');
  };
  const judged = async (): Promise<string[]> => {
    const empty = createEmptyWorkTree();
    try {
      const shadow = await createShadowGitDir(repo.dir, join(repo.dir, '.git'), empty);
      return [...(await binaryPaths(repo.dir, head, undefined, shadow))].sort();
    } finally {
      removeEmptyWorkTree(empty);
    }
  };

  beforeAll(() => {
    repo = createTempRepo();
    head = repo.commit(
      {
        'a.ts': 'one\ntwo\n',
        'big.ts': `${'x\n'.repeat(2001)}`,
        'f.dat': 'plain\ntext\nlines\n',
        '.gitattributes': '*.dat diff=dat\n',
      },
      { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' },
    );
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-binary-keys-')));
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  it('counts both files when neither key is set', async () => {
    expect(await judged()).toEqual([]);
    expect(lastTotal(lcc('none.html'))).toBe(2 + 2001 + 3 + 1);
  });

  it('honours a local core.bigFileThreshold', async () => {
    repo.git(['config', 'core.bigFileThreshold', '1k']);
    try {
      expect(await judged()).toEqual(['big.ts']);
      expect(lastTotal(lcc('big.html'))).toBe(2 + 3 + 1);
    } finally {
      repo.git(['config', '--unset', 'core.bigFileThreshold']);
    }
  });

  it('honours a local diff.<driver>.binary named by a committed diff attribute', async () => {
    repo.git(['config', 'diff.dat.binary', 'true']);
    try {
      expect(await judged()).toEqual(['f.dat']);
      expect(lastTotal(lcc('driver.html'))).toBe(2 + 2001 + 1);
    } finally {
      repo.git(['config', '--unset', 'diff.dat.binary']);
    }
  });
});
