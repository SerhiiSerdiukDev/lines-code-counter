import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { binaryPaths } from '../../../src/git/binary.js';
import { createEmptyWorkTree, removeEmptyWorkTree } from '../../../src/git/tempDir.js';
import { cliEntry } from '../../helpers/buildCli.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const ada = { name: 'Test User', email: 'tu@example.test' };

/** Only committed .gitattributes affect binary judgement (sad.md §8 Counted entries, review G-06). */
describe('git/binary — repository-local attribute sources are shut out', () => {
  let repo: TempRepo;
  let work: string;
  let empty: string;
  let head: string;
  let baseline: string;

  const lcc = (out: string): string => {
    const res = spawnSync(process.execPath, [cliEntry, '-o', join(work, out), repo.dir], { cwd: work, encoding: 'utf8' });
    expect(res.stderr).toBe('lcc: report written\n');
    return readFileSync(join(work, out), 'utf8');
  };

  beforeAll(() => {
    repo = createTempRepo();
    repo.commit({ 'a.ts': 'one\ntwo\n', 'b.md': '# b\n' }, { author: ada, date: '2024-01-10T00:00:00Z', message: 'one' });
    head = repo.commit({ 'a.ts': 'one\ntwo\nthree\n' }, { author: ada, date: '2024-02-10T00:00:00Z', message: 'two' });
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-binary-')));
    empty = createEmptyWorkTree();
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
      expect([...(await binaryPaths(repo.dir, head, undefined, empty))]).toEqual([]);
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
      expect([...(await binaryPaths(repo.dir, head, undefined, empty))]).toEqual([]);
      expect(lcc('local.html')).toBe(baseline);
    } finally {
      repo.git(['config', '--unset', 'core.attributesFile']);
    }
  });

  it('still honours the committed .gitattributes at the sample point', async () => {
    const sha = repo.commit({ '.gitattributes': '*.md binary\n' }, { author: ada, date: '2024-03-10T00:00:00Z', message: 'attrs' });
    expect([...(await binaryPaths(repo.dir, sha, undefined, empty))]).toEqual(['b.md']);
  });
});
