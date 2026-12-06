import { describe, expect, it } from 'vitest';

import type { ReportModel } from '../../../src/analysis/reportModel.js';
import { escapeHtml } from '../../../src/report/escape.js';
import { formatCount, formatShare } from '../../../src/report/format.js';
import { COMPOSITION_FRAMING } from '../../../src/report/notices.js';
import { renderCompositionTables, renderSettings, table } from '../../../src/report/tables.js';

const EMPTY_VIEW = { granularity: 'monthly', dimension: 'fileType', periods: [], series: [], totals: [], incompleteLastPeriod: false } as const;

function model(over: Partial<ReportModel> = {}): ReportModel {
  return {
    repoRoot: '/repo',
    head: { sha: 'c'.repeat(40), committerDateUtc: '2024-03-01T10:00:00Z' },
    tables: {
      total: 1_234_567,
      byFileType: [
        { key: '.ts', label: '.ts', lines: 1_000_000, share: 1_000_000 / 1_234_567 },
        { key: '(no extension)', label: '(no extension)', lines: 234_567, share: 234_567 / 1_234_567 },
      ],
      byAuthor: [
        { key: 'a@example.test', label: '<b>Test User</b>', email: 'a@example.test', lines: 1_234_000, share: 1_234_000 / 1_234_567 },
        { key: 'b@example.test', label: 'Other User', email: 'b@example.test', lines: 567, share: 567 / 1_234_567 },
      ],
    },
    data: {
      schemaVersion: 1,
      views: {
        monthlyFileType: EMPTY_VIEW,
        monthlyAuthor: { ...EMPTY_VIEW, dimension: 'author' },
        yearlyFileType: { ...EMPTY_VIEW, granularity: 'yearly' },
        yearlyAuthor: { ...EMPTY_VIEW, granularity: 'yearly', dimension: 'author' },
      },
    },
    patterns: [
      { pattern: 'dist/', source: 'default' },
      { pattern: '*.snap', source: 'config' },
      { pattern: '<e2e>/', source: 'cli' },
    ],
    binaryExcluded: 3,
    invalidNamesSkipped: 0,
    overrides: [],
    ...over,
  };
}

const cells = (html: string, sectionId: string): string[][] => {
  const section = new RegExp(`<section id="${sectionId}">([\\s\\S]*?)</section>`).exec(html)?.[1] ?? '';
  return [...section.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => [...(m[1] ?? '').matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => c[1] ?? ''));
};

describe('report/format', () => {
  it('formats counts with fixed comma grouping', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(1000)).toBe('1,000');
    expect(formatCount(1_234_567)).toBe('1,234,567');
  });

  it('formats shares with one fixed decimal', () => {
    expect(formatShare(0.0004)).toBe('0.0%');
    expect(formatShare(0.5)).toBe('50.0%');
    expect(formatShare(1)).toBe('100.0%');
    expect(formatShare(1 / 3)).toBe('33.3%');
  });
});

describe('report/tables — table helper', () => {
  it('escapes every cell and the caption', () => {
    const html = table({ caption: '<c>', columns: [{ label: '<h>' }, { label: 'n', numeric: true }], rows: [['<x>', '1']] });
    expect(html).toContain('<caption>&lt;c&gt;</caption>');
    expect(html).toContain('<th scope="col">&lt;h&gt;</th>');
    expect(html).toContain('<td>&lt;x&gt;</td>');
    expect(html).toContain('<td class="num">1</td>');
  });
});

describe('report/tables — composition tables (AC-03, AC-03b, AC-16)', () => {
  const html = renderCompositionTables(model());

  it('lists file types in model order with counts and shares', () => {
    expect(cells(html, 'by-file-type')).toEqual([
      ['File type', 'Lines', 'Share'],
      ['.ts', '1,000,000', '81.0%'],
      ['(no extension)', '234,567', '19.0%'],
      ['Total', '1,234,567', '100.0%'],
    ]);
  });

  it('lists authors by name and email, escaped', () => {
    expect(cells(html, 'by-author')).toEqual([
      ['Author', 'Email', 'Lines', 'Share'],
      ['&lt;b&gt;Test User&lt;/b&gt;', 'a@example.test', '1,234,000', '100.0%'],
      ['Other User', 'b@example.test', '567', '0.0%'],
      ['Total', '', '1,234,567', '100.0%'],
    ]);
  });

  it('places the composition framing beside the author table', () => {
    const author = /<section id="by-author">([\s\S]*?)<\/section>/.exec(html)?.[1] ?? '';
    expect(author).toContain(escapeHtml(COMPOSITION_FRAMING));
  });

  it('states the commit and date the tables describe', () => {
    expect(html).toContain('c'.repeat(12));
    expect(html).toContain('2024-03-01 10:00:00 UTC');
  });
});

describe('report/tables — run settings (AC-05, AC-06, AC-15b)', () => {
  it('lists every pattern with its source and the binary count', () => {
    const html = renderSettings(model());
    expect(cells(html, 'settings')).toEqual([
      ['Pattern', 'Source'],
      ['dist/', 'default'],
      ['*.snap', 'configuration file'],
      ['&lt;e2e&gt;/', 'command line'],
    ]);
    expect(html).toMatch(/3 files excluded as binary/);
    expect(html).not.toContain('not valid UTF-8');
  });

  it('says how many files were skipped for a name that is not valid UTF-8 (review F-12)', () => {
    expect(renderSettings(model({ invalidNamesSkipped: 1 }))).toContain('<p>1 file skipped at one or more sample points: its name is not valid UTF-8.</p>');
    expect(renderSettings(model({ invalidNamesSkipped: 1200 }))).toContain('<p>1,200 files skipped at one or more sample points: their names are not valid UTF-8.</p>');
  });

  it('renders no overrides section when there are none', () => {
    expect(renderSettings(model())).not.toContain('id="overrides"');
  });

  it('renders each alias override: address, mailmap person, alias person', () => {
    const html = renderSettings(
      model({
        overrides: [
          {
            email: 'shared@example.test',
            mailmap: { name: 'Test User', email: 'tu@example.test' },
            alias: { name: '<i>Other</i>', email: 'other@example.test' },
          },
        ],
      }),
    );
    expect(cells(html, 'overrides')).toEqual([
      ['Address', 'Repository mailmap', 'Alias list (used)'],
      ['shared@example.test', 'Test User &lt;tu@example.test&gt;', '&lt;i&gt;Other&lt;/i&gt; &lt;other@example.test&gt;'],
    ]);
  });
});
