import { describe, expect, it } from 'vitest';

import type { Composition } from '../../../src/analysis/composition.js';
import type { ReportModel } from '../../../src/analysis/reportModel.js';
import { buildTables } from '../../../src/analysis/tables.js';
import { buildViews, type MonthComposition } from '../../../src/analysis/views.js';
import { renderReport } from '../../../src/report/render.js';

const AUTHORS = 100;
const TYPES = 50;
const MONTHS = 72;

function syntheticModel(): ReportModel {
  const authors = new Map(
    Array.from({ length: AUTHORS }, (_, i) => [`user${i}@example.test`, { name: `Test User ${i}`, email: `user${i}@example.test` }]),
  );
  const points: MonthComposition[] = Array.from({ length: MONTHS }, (_, m) => {
    const byFileType = new Map(Array.from({ length: TYPES }, (_, t) => [`.ext${t}`, (m + 1) * (t + 1) * 20]));
    const total = [...byFileType.values()].reduce((s, n) => s + n, 0);
    const byAuthor = new Map<string, number>();
    let left = total;
    for (let a = 0; a < AUTHORS - 1; a += 1) {
      const n = Math.floor(total / AUTHORS);
      byAuthor.set(`user${a}@example.test`, n);
      left -= n;
    }
    byAuthor.set(`user${AUTHORS - 1}@example.test`, left);
    const composition: Composition = { byFileType, byAuthor, total };
    const year = 2019 + Math.floor(m / 12);
    return { month: `${year}-${String((m % 12) + 1).padStart(2, '0')}`, composition };
  });
  const head = points.at(-1)?.composition as Composition;
  return {
    repoRoot: '/home/test-user/code/web-app',
    head: { sha: 'f'.repeat(40), committerDateUtc: '2024-12-15T00:00:00Z' },
    tables: buildTables(head, authors),
    data: { schemaVersion: 1, views: buildViews(points, authors) },
    patterns: [{ pattern: 'dist/', source: 'default' }],
    binaryExcluded: 0,
    invalidNamesSkipped: 0,
    overrides: [],
  };
}

describe('report/render — renderReport', () => {
  const model = syntheticModel();
  const html = renderReport(model);

  it('composes header, tables, charts, settings and the data block in one document (AC-01)', () => {
    for (const id of ['by-file-type', 'by-author', 'line-chart', 'stacked-chart', 'settings']) {
      expect(html).toContain(`<section id="${id}">`);
    }
    expect(html).toContain('<title>lcc report — web-app</title>');
    expect(html).toContain('/home/test-user/code/web-app');
    const block = /<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(block)).toEqual(model.data);
    expect(html.indexOf('id="by-file-type"')).toBeLessThan(html.indexOf('id="line-chart"'));
  });

  it('lists every author in the table while charts carry at most 11 series (AC-11)', () => {
    expect(html.match(/@example\.test<\/td>/g)).toHaveLength(AUTHORS);
    expect(model.data.views.monthlyAuthor.series).toHaveLength(11);
  });

  it('stays within 5 MB for 72 months × 100 authors × 50 file types (NFR report size)', () => {
    expect(Buffer.byteLength(html, 'utf8')).toBeLessThanOrEqual(5 * 1024 * 1024);
  });

  it('is deterministic', () => {
    expect(renderReport(model)).toBe(html);
  });
});
