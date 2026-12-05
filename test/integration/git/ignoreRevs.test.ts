import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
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
