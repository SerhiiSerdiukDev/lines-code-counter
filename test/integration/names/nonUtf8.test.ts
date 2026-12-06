import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { listTree } from '../../../src/git/tree.js';
import { cliEntry } from '../../helpers/buildCli.js';
import { buildLatin1NameRepo, buildPastLatin1NameRepo } from '../../helpers/fixtures.js';
import type { TempRepo } from '../../helpers/tempRepo.js';

describe('paths whose names are not valid UTF-8 (review F-12; AC-01, AC-05)', () => {
  let repo: TempRepo;
  let work: string;

  beforeAll(() => {
    repo = buildLatin1NameRepo();
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-names-')));
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  it('listTree flags the entry instead of decoding its name lossily', async () => {
    const entries = await listTree(repo.dir, repo.git(['rev-parse', 'HEAD']));
    const flagged = entries.filter((e) => e.invalidName === true);
    expect(flagged).toHaveLength(1);
    expect(entries.filter((e) => e.invalidName !== true).map((e) => e.path).sort()).toEqual(['a.ts', 'cafe.txt']);
  });

  it('runs to the end, leaves the file out of every figure and says how many were skipped', () => {
    const res = spawnSync(process.execPath, [cliEntry, '-o', join(work, 'r.html'), repo.dir], { cwd: work, encoding: 'utf8' });
    expect(res.stderr).toBe('lcc: report written\n');
    expect(res.status).toBe(0);
    const html = readFileSync(join(work, 'r.html'), 'utf8');
    const data = JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '') as {
      views: { monthlyFileType: { totals: number[] } };
    };
    expect(data.views.monthlyFileType.totals).toEqual([3, 3]);
    expect(html).toContain('<p>1 file skipped at one or more sample points: its name is not valid UTF-8.</p>');
  });
});

describe('a non-UTF-8 name that exists only in the past (review H-05; AC-05)', () => {
  it('is still counted as skipped, once per distinct name', () => {
    const repo = buildPastLatin1NameRepo();
    const work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-names-past-')));
    try {
      const res = spawnSync(process.execPath, [cliEntry, '-o', join(work, 'r.html'), repo.dir], { cwd: work, encoding: 'utf8' });
      expect(res.stderr).toBe('lcc: report written\n');
      const html = readFileSync(join(work, 'r.html'), 'utf8');
      const data = JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '') as {
        views: { monthlyFileType: { totals: number[] } };
      };
      expect(data.views.monthlyFileType.totals).toEqual([2, 2, 2]);
      expect(html).toContain('<p>2 files skipped at one or more sample points: their names are not valid UTF-8.</p>');
    } finally {
      repo.cleanup();
      rmSync(work, { recursive: true, force: true });
    }
  });
});
