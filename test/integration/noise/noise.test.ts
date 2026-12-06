import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliEntry } from '../../helpers/buildCli.js';
import { buildNoiseRepo } from '../../helpers/fixtures.js';
import type { TempRepo } from '../../helpers/tempRepo.js';

interface View {
  series: { key: string; values: number[] }[];
  totals: number[];
}
type Views = Record<'monthlyFileType' | 'monthlyAuthor' | 'yearlyFileType' | 'yearlyAuthor', View>;

const dataOf = (html: string): Views =>
  (JSON.parse(/<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '') as { views: Views }).views;
const section = (html: string, id: string): string => new RegExp(`<section id="${id}">([\\s\\S]*?)</section>`).exec(html)?.[1] ?? '';

/** Built-CLI proof of the noise exclusions (AC-05) and a team lead's own pattern (AC-06). */
describe('noise and user ignore patterns end to end (AC-05, AC-06)', () => {
  let repo: TempRepo;
  let work: string;

  const lcc = (out: string, args: string[]): string => {
    const res = spawnSync(process.execPath, [cliEntry, '-o', join(work, out), ...args, repo.dir], { cwd: work, encoding: 'utf8' });
    expect(res.stderr).toBe('lcc: report written\n');
    expect(res.status).toBe(0);
    return readFileSync(join(work, out), 'utf8');
  };

  /** Only the two source files count: 3 lines of app.ts + 2 of README.md, at every point and in every view. */
  function expectOnlySource(html: string): void {
    const views = dataOf(html);
    for (const view of Object.values(views)) {
      expect(view.totals.at(-1)).toBe(5);
    }
    expect(views.monthlyFileType.series.map((s) => s.key).sort()).toEqual(['.md', '.ts']);
    expect(views.yearlyFileType.series.map((s) => s.key).sort()).toEqual(['.md', '.ts']);
    const byType = section(html, 'by-file-type');
    expect(byType).toContain('<td>.ts</td><td class="num">3</td>');
    expect(byType).toContain('<td>.md</td><td class="num">2</td>');
    for (const noise of ['.lock', '.js', '.png', '.snap']) expect(byType).not.toContain(`<td>${noise}</td>`);
    expect(section(html, 'settings')).toContain('<p>1 file excluded as binary at the checked-out commit');
  }

  beforeAll(() => {
    repo = buildNoiseRepo();
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-noise-')));
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  it('excludes default noise and binary files, and lists the default patterns (AC-05)', () => {
    const html = lcc('default.html', []);
    const views = dataOf(html);
    // Without the user's pattern the snapshot is the only extra file type.
    expect(views.monthlyFileType.series.map((s) => s.key).sort()).toEqual(['.md', '.snap', '.ts']);
    const settings = section(html, 'settings');
    for (const p of ['yarn.lock', 'dist/', 'vendor/', '*.png']) {
      if (p === 'yarn.lock') expect(settings).toContain('<td>*.lock</td><td>default</td>');
      else expect(settings).toContain(`<td>${p}</td><td>default</td>`);
    }
    expect(settings).toContain('<p>1 file excluded as binary at the checked-out commit');
  });

  it('adds a command-line pattern to every table and view, listed with its source (AC-06)', () => {
    const html = lcc('cli.html', ['--ignore', '*.snap']);
    expectOnlySource(html);
    expect(section(html, 'settings')).toContain('<td>*.snap</td><td>command line</td>');
  });

  it('adds a configuration-file pattern the same way (AC-06)', () => {
    const config = join(work, 'lcc.json');
    writeFileSync(config, JSON.stringify({ ignore: ['*.snap'] }));
    const html = lcc('config.html', ['-c', config]);
    expectOnlySource(html);
    expect(section(html, 'settings')).toContain('<td>*.snap</td><td>configuration file</td>');
  });
});
