import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { chartJsSource, renderCharts } from '../../../src/report/charts.js';
import { escapeHtml } from '../../../src/report/escape.js';
import { COMPOSITION_FRAMING } from '../../../src/report/notices.js';
import { renderPage } from '../../../src/report/page.js';
import { VIEW_SWITCHER } from '../../../src/report/viewSwitcher.js';

const sha256 = (s: string) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;

describe('report/charts — chartJsSource', () => {
  it('reads the Chart.js UMD bundle that defines the Chart global', () => {
    const src = chartJsSource();
    expect(src).toMatch(/^\/\*!\s*\n \* Chart\.js v4\./);
    expect(src).toContain('window.Chart=');
    expect(src).not.toContain('sourceMappingURL');
    expect(src).not.toMatch(/<\/script/i);
  });

  it('carries the full MIT notices of Chart.js and @kurkle/color (review F-23)', () => {
    const src = chartJsSource();
    const notices = [...src.matchAll(/\/\*![\s\S]*?\*\//g)].map((m) => m[0]);
    const licences = notices.filter((n) => n.includes('Permission is hereby granted, free of charge'));
    expect(licences).toHaveLength(2);
    expect(licences.some((n) => n.includes('Chart.js Contributors'))).toBe(true);
    expect(licences.some((n) => /Copyright \(c\) \d{4}(-\d{4})? Jukka Kurkela/.test(n))).toBe(true);
  });
});

describe('report/charts — renderCharts (AC-08, AC-12)', () => {
  const { sections, scripts } = renderCharts();
  const html = sections.join('\n');

  it('renders a line chart and a stacked-column chart', () => {
    expect(html.match(/<canvas /g)).toHaveLength(2);
    expect(html).toContain('id="chart-line"');
    expect(html).toContain('id="chart-stacked"');
  });

  it('gives each chart granularity and dimension switches, defaulting to monthly by file type', () => {
    for (const chart of ['line', 'stacked']) {
      const controls = new RegExp(`<div class="controls" data-chart="${chart}">([\\s\\S]*?)</div>`).exec(html)?.[1] ?? '';
      expect(controls).toMatch(/data-granularity="monthly" aria-pressed="true"/);
      expect(controls).toMatch(/data-granularity="yearly" aria-pressed="false"/);
      expect(controls).toMatch(/data-dimension="fileType" aria-pressed="true"/);
      expect(controls).toMatch(/data-dimension="author" aria-pressed="false"/);
    }
  });

  it('places the composition framing beside each chart (AC-16)', () => {
    expect(html.split(escapeHtml(COMPOSITION_FRAMING))).toHaveLength(3);
  });

  it('inlines Chart.js once, then the view switcher', () => {
    expect(scripts).toEqual([chartJsSource(), VIEW_SWITCHER]);
  });

  it('lists both script hashes in the page CSP', () => {
    const page = renderPage({ title: 't', header: '', sections, scripts, data: {} });
    expect(page).toContain(`script-src ${sha256(chartJsSource())} ${sha256(VIEW_SWITCHER)}`);
    expect(page.split('window.Chart=')).toHaveLength(2);
  });
});

describe('report/viewSwitcher — VIEW_SWITCHER', () => {
  it('reads the data block and picks one of the four precomputed views', () => {
    expect(VIEW_SWITCHER).toContain("getElementById('lcc-data')");
    for (const name of ['FileType', 'Author']) expect(VIEW_SWITCHER).toContain(`'${name}'`);
    expect(VIEW_SWITCHER).toContain('incompleteLastPeriod');
    expect(VIEW_SWITCHER).toContain('(incomplete)');
    expect(VIEW_SWITCHER).toMatch(/stacked:\s*true/);
  });

  it('computes nothing an AC depends on: no sums or sorting', () => {
    expect(VIEW_SWITCHER).not.toMatch(/\.sort\(|\.reduce\(/);
  });
});
