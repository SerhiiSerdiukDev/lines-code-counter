/**
 * The two over-time charts (AC-08, AC-12): markup with granularity and dimension switches, plus
 * the inlined Chart.js UMD bundle (repo ADR-0004 — the only chart library) and the view switcher.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { renderFraming } from './notices.js';
import { VIEW_SWITCHER } from './viewSwitcher.js';

let cached: string | undefined;

/** The folder holding a resolved module's package.json. */
function packageRoot(resolved: string): string {
  let dir = dirname(resolved);
  while (!existsSync(join(dir, 'package.json')) && dirname(dir) !== dir) dir = dirname(dir);
  return dir;
}

/** A licence text as a kept `/*! … *\/` comment (minifiers and our CSP hash keep it verbatim). */
function licenceComment(path: string): string {
  const text = readFileSync(path, 'utf8').replace(/\*\//g, '* /').trimEnd();
  return `/*!\n${text.split('\n').map((l) => ` * ${l}`.trimEnd()).join('\n')}\n */\n`;
}

/**
 * The Chart.js UMD bundle from node_modules, read at render time; source-map comment removed. The
 * full MIT notices of Chart.js and of the colour library bundled into it travel with every report
 * (review F-23).
 */
export function chartJsSource(): string {
  if (cached === undefined) {
    // The package exports map hides dist/ subpaths; the UMD file sits beside the main entry.
    const entry = createRequire(import.meta.url).resolve('chart.js');
    const chartRoot = packageRoot(entry);
    const colourRoot = packageRoot(createRequire(entry).resolve('@kurkle/color'));
    const source = readFileSync(join(dirname(entry), 'chart.umd.min.js'), 'utf8');
    cached =
      source.replace(/\n?\/\/# sourceMappingURL=\S*\s*$/, '\n') +
      licenceComment(join(chartRoot, 'LICENSE.md')) +
      licenceComment(join(colourRoot, 'LICENSE'));
    if (/<\/script/i.test(cached)) throw new Error('Chart.js bundle cannot be inlined: it contains </script');
  }
  return cached;
}

function controls(chart: string): string {
  const button = (attr: string, value: string, label: string, pressed: boolean): string =>
    `<button type="button" ${attr}="${value}" aria-pressed="${pressed ? 'true' : 'false'}">${label}</button>`;
  return [
    `<div class="controls" data-chart="${chart}">`,
    '<fieldset><legend>Granularity</legend>',
    button('data-granularity', 'monthly', 'Monthly', true),
    button('data-granularity', 'yearly', 'Yearly', false),
    '</fieldset>',
    '<fieldset><legend>Series</legend>',
    button('data-dimension', 'fileType', 'File type', true),
    button('data-dimension', 'author', 'Author', false),
    '</fieldset>',
    '</div>',
  ].join('');
}

function chartSection(id: string, chart: string, title: string, description: string): string {
  return [
    `<section id="${id}">`,
    `<h2>${title}</h2>`,
    `<p>${description}</p>`,
    controls(chart),
    renderFraming(),
    `<p class="incomplete" data-incomplete-for="${chart}" hidden>The last year ends before December: its value is the checked-out commit's composition, marked (incomplete).</p>`,
    `<div class="chart-box"><canvas id="chart-${chart}" role="img" aria-label="${title}"></canvas></div>`,
    NO_SCRIPT,
    '</section>',
  ].join('\n');
}

const NO_SCRIPT =
  '<noscript><p class="notice">The charts need JavaScript. The tables above show the composition at the checked-out commit.</p></noscript>';

/** In place of both charts when no sample point has a counted line (review F-18). */
const NO_DATA = [
  '<section id="no-data">',
  '<h2>Over time</h2>',
  '<p>No counted lines anywhere in the analysed history: every file is ignored, binary or skipped; see the ignore patterns in effect below.</p>',
  '</section>',
].join('\n');

export interface ChartsRender {
  readonly sections: readonly string[];
  /** In execution order: Chart.js, then the view switcher. */
  readonly scripts: readonly string[];
}

/** `hasData`: some sample point has a counted line; otherwise a note replaces the charts and no script runs. */
export function renderCharts(hasData = true): ChartsRender {
  if (!hasData) return { sections: [NO_DATA], scripts: [] };
  return {
    sections: [
      chartSection(
        'line-chart',
        'line',
        'Surviving lines over time',
        'One point per month (or per year: the composition at December, or at the checked-out commit for the last year). Up to ten series are shown: those present at the latest point, largest first, then earlier ones by their peak; the rest are grouped as Others.',
      ),
      chartSection(
        'stacked-chart',
        'stacked',
        'Composition over time',
        'Each column stacks the parts of one month or year; its height is the total surviving lines at that point.',
      ),
    ],
    scripts: [chartJsSource(), VIEW_SWITCHER],
  };
}
