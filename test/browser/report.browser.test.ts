/**
 * E2E-through-UI (test-plan.md): the generated report opened from a file in headless Chromium with
 * the network blocked. Proves wiring and inertness only; every figure rule is unit-tested (ADR-0006).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium, type Browser, type Page } from 'playwright-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { cliEntry } from '../helpers/buildCli.js';
import { buildInjectionClone, buildManyAuthorsRepo, buildNothingCountedRepo, buildSameNameRepo, INJECTION } from '../helpers/fixtures.js';
import type { TempRepo } from '../helpers/tempRepo.js';

/** The few browser globals the page callbacks use; the project's TypeScript has no DOM lib. */
interface PageElement {
  hidden: boolean;
  textContent: string | null;
  getAttribute(name: string): string | null;
}
interface PageGlobals {
  document: {
    getElementById(id: string): PageElement | null;
    querySelector(selector: string): PageElement | null;
    addEventListener(type: 'securitypolicyviolation', fn: (e: { violatedDirective: string; blockedURI: string }) => void): void;
  };
  __csp: string[];
  pwned?: unknown;
  lccCharts: Record<
    string,
    {
      data: { labels: string[]; datasets: { label: string; data: number[]; borderColor: string; borderDash?: number[] }[] };
      options: { scales: { x?: { stacked?: boolean }; y?: { stacked?: boolean } } };
      legend: { legendItems: { text: string; pointStyle?: string; lineDash?: number[]; strokeStyle?: string }[] };
    }
  >;
}

interface Observed {
  external: string[];
  consoleErrors: string[];
  pageErrors: string[];
  dialogs: string[];
}

interface ChartState {
  view: string | null;
  labels: string[];
  datasets: string[];
  stackedX: boolean;
  stackedY: boolean;
  columnSums: number[];
  incompleteNoteShown: boolean;
  /** The canvas's accessible name. */
  ariaLabel: string | null;
  /** Colour + dash per dataset. */
  styles: string[];
}

let browser: Browser;
let work: string;

function generate(repoDir: string, name: string): string {
  const out = join(work, name);
  const res = spawnSync(process.execPath, [cliEntry, '-o', out, repoDir], { cwd: work, encoding: 'utf8' });
  expect(res.stderr).toBe('lcc: report written\n');
  return out;
}

/** Opens a report from disk, recording every non-file request (then aborted) and every error. */
async function open(file: string, waitForCharts = true): Promise<{ page: Page; seen: Observed }> {
  const context = await browser.newContext({ offline: true });
  const seen: Observed = { external: [], consoleErrors: [], pageErrors: [], dialogs: [] };
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('file:')) return route.continue();
    seen.external.push(url);
    return route.abort();
  });
  await context.addInitScript(() => {
    const w = globalThis as unknown as PageGlobals;
    w.__csp = [];
    w.document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') seen.consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => seen.pageErrors.push(e.message));
  page.on('dialog', (d) => {
    seen.dialogs.push(d.message());
    void d.dismiss();
  });
  await page.goto(pathToFileURL(file).href);
  if (waitForCharts) await page.waitForFunction(() => 'lccCharts' in globalThis);
  return { page, seen };
}

/**
 * Asserts the page stayed inert since the last check: no CSP violation, page or console error,
 * outgoing request or dialog. Then clears what was seen, so the next check covers only its own test.
 * Runs after every test, before the next reload wipes the page's CSP record (review G-10).
 */
async function expectInert(page: Page, seen: Observed): Promise<void> {
  const csp = await page.evaluate(() => (globalThis as unknown as PageGlobals).__csp.splice(0));
  const observed = { csp, ...structuredClone(seen) };
  for (const list of Object.values(seen) as string[][]) list.length = 0;
  expect(observed).toEqual({ csp: [], external: [], consoleErrors: [], pageErrors: [], dialogs: [] });
}

function chart(page: Page, name: 'line' | 'stacked'): Promise<ChartState> {
  return page.evaluate((n) => {
    const { document, lccCharts } = globalThis as unknown as PageGlobals;
    const c = lccCharts[n];
    if (c === undefined) throw new Error(`no chart ${n}`);
    const sums = c.data.labels.map((_, i) => c.data.datasets.reduce((s, d) => s + (d.data[i] ?? 0), 0));
    return {
      view: document.getElementById(`chart-${n}`)?.getAttribute('data-view') ?? null,
      labels: c.data.labels,
      datasets: c.data.datasets.map((d) => d.label),
      stackedX: c.options.scales.x?.stacked === true,
      stackedY: c.options.scales.y?.stacked === true,
      columnSums: sums,
      incompleteNoteShown: document.querySelector(`[data-incomplete-for="${n}"]`)?.hidden === false,
      ariaLabel: document.getElementById(`chart-${n}`)?.getAttribute('aria-label') ?? null,
      styles: c.data.datasets.map((d) => `${d.borderColor} ${JSON.stringify(d.borderDash ?? [])}`),
    };
  }, name);
}

const click = (page: Page, name: string, attr: string, value: string) =>
  page.click(`.controls[data-chart="${name}"] button[${attr}="${value}"]`);

/** aria-pressed of the four buttons of one chart, as `granularity/dimension` → pressed. */
async function pressed(page: Page, name: string): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const [attr, value] of [['data-granularity', 'monthly'], ['data-granularity', 'yearly'], ['data-dimension', 'fileType'], ['data-dimension', 'author']] as const) {
    out[value] = await page.getAttribute(`.controls[data-chart="${name}"] button[${attr}="${value}"]`, 'aria-pressed');
  }
  return out;
}

function months(from: string, to: string): string[] {
  const out: string[] = [];
  for (let [y, m] = from.split('-').map(Number) as [number, number]; `${y}-${String(m).padStart(2, '0')}` <= to; ) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    [y, m] = m === 12 ? [y + 1, 1] : [y, m + 1];
  }
  return out;
}

beforeAll(async () => {
  browser = await chromium.launch();
  work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-browser-')));
});
afterAll(async () => {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
});

describe('report in a browser: charts and switches (AC-01, AC-08, AC-09b, AC-11, AC-12)', () => {
  let repo: TempRepo;
  let page: Page;
  let seen: Observed;
  let totals: { monthly: number[]; yearly: number[] };

  beforeAll(async () => {
    repo = buildManyAuthorsRepo();
    ({ page, seen } = await open(generate(repo.dir, 'many.html')));
    totals = await page.evaluate(() => {
      const { document } = globalThis as unknown as PageGlobals;
      const d = JSON.parse(document.getElementById('lcc-data')?.textContent ?? '') as {
        views: { monthlyFileType: { totals: number[] }; yearlyFileType: { totals: number[] } };
      };
      return { monthly: d.views.monthlyFileType.totals, yearly: d.views.yearlyFileType.totals };
    });
  });
  afterAll(async () => {
    await page.context().close();
    repo.cleanup();
  });
  // Every test starts from the default view, so each one runs alone (review F-21), and is checked
  // for inertness before the next reload (review G-10).
  beforeEach(async () => {
    await page.reload();
    await page.waitForFunction(() => 'lccCharts' in globalThis);
  });
  afterEach(async () => {
    await expectInert(page, seen);
  });

  it('opens offline with zero outgoing requests, both tables and both charts drawn (AC-01)', async () => {
    expect(seen.external).toEqual([]);
    expect(await page.locator('#by-file-type table').isVisible()).toBe(true);
    expect(await page.locator('#by-author table tbody tr').count()).toBe(12);
    for (const n of ['line', 'stacked']) {
      const box = await page.locator(`#chart-${n}`).boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(0);
      expect(box?.height ?? 0).toBeGreaterThan(0);
    }
  });

  it('defaults to monthly by file type: one point per month, first commit to HEAD (AC-08)', async () => {
    const line = await chart(page, 'line');
    expect(line.view).toBe('monthlyFileType');
    expect(line.labels).toEqual(months('2022-03', '2024-05'));
    expect(line.datasets.sort()).toEqual(['.md', '.py', '.ts']);
    expect(line.incompleteNoteShown).toBe(false);
  });

  it('switches the line chart to yearly and marks only the incomplete last year (AC-08, AC-09b)', async () => {
    await click(page, 'line', 'data-granularity', 'yearly');
    const line = await chart(page, 'line');
    expect(line.view).toBe('yearlyFileType');
    expect(line.labels).toEqual(['2022', '2023', '2024 (incomplete)']);
    expect(line.incompleteNoteShown).toBe(true);
    expect(await page.getAttribute('.controls[data-chart="line"] button[data-granularity="yearly"]', 'aria-pressed')).toBe('true');
    // The other chart keeps its own view.
    expect((await chart(page, 'stacked')).view).toBe('monthlyFileType');
  });

  it('switches the line chart to authors: ten series plus Others, last (AC-11)', async () => {
    await click(page, 'line', 'data-granularity', 'yearly');
    await click(page, 'line', 'data-dimension', 'author');
    const line = await chart(page, 'line');
    expect(line.view).toBe('yearlyAuthor');
    expect(line.datasets).toHaveLength(11);
    expect(line.datasets.at(-1)).toBe('Others');
    await click(page, 'line', 'data-granularity', 'monthly');
    expect((await chart(page, 'line')).view).toBe('monthlyAuthor');
  });

  it('stacks columns whose height is the total, with the same switches (AC-12)', async () => {
    let stacked = await chart(page, 'stacked');
    expect(stacked.stackedX && stacked.stackedY).toBe(true);
    expect(stacked.columnSums).toEqual(totals.monthly);
    await click(page, 'stacked', 'data-granularity', 'yearly');
    await click(page, 'stacked', 'data-dimension', 'author');
    stacked = await chart(page, 'stacked');
    expect(stacked.view).toBe('yearlyAuthor');
    expect(stacked.labels.at(-1)).toBe('2024 (incomplete)');
    expect(stacked.datasets).toHaveLength(11);
    expect(stacked.columnSums).toEqual(totals.yearly);
    expect(stacked.incompleteNoteShown).toBe(true);
    expect((await chart(page, 'line')).view).toBe('monthlyFileType');
  });

  it('draws each full year as its December value, not a sum, and the incomplete year as its last month (AC-09, review H-11)', async () => {
    await click(page, 'stacked', 'data-granularity', 'yearly');
    const yearly = (await chart(page, 'stacked')).columnSums;
    const periods = months('2022-03', '2024-05');
    const monthly = (month: string): number => totals.monthly[periods.indexOf(month)] ?? Number.NaN;
    expect(yearly).toEqual([monthly('2022-12'), monthly('2023-12'), monthly('2024-05')]);
    const sum2023 = periods.filter((m) => m.startsWith('2023-')).reduce((acc, m) => acc + monthly(m), 0);
    expect(yearly[1]).toBeLessThan(sum2023);
  });

  it('switches back from authors to file types, pressing exactly the chosen buttons (AC-08, AC-12)', async () => {
    await click(page, 'line', 'data-dimension', 'author');
    expect(await pressed(page, 'line')).toEqual({ monthly: 'true', yearly: 'false', fileType: 'false', author: 'true' });
    await click(page, 'line', 'data-dimension', 'fileType');
    const line = await chart(page, 'line');
    expect(line.view).toBe('monthlyFileType');
    expect(line.datasets.sort()).toEqual(['.md', '.py', '.ts']);
    expect(await pressed(page, 'line')).toEqual({ monthly: 'true', yearly: 'false', fileType: 'true', author: 'false' });
    expect(await pressed(page, 'stacked')).toEqual({ monthly: 'true', yearly: 'false', fileType: 'true', author: 'false' });
  });

  it('switches from the keyboard: Enter and Space on a focused button (AC-08)', async () => {
    await page.focus('.controls[data-chart="stacked"] button[data-granularity="yearly"]');
    await page.keyboard.press('Enter');
    expect((await chart(page, 'stacked')).view).toBe('yearlyFileType');
    await page.focus('.controls[data-chart="stacked"] button[data-dimension="author"]');
    await page.keyboard.press('Space');
    expect((await chart(page, 'stacked')).view).toBe('yearlyAuthor');
  });

  it('names the current view and range in the chart\'s accessible label (review F-22)', async () => {
    expect((await chart(page, 'line')).ariaLabel).toBe('Surviving lines over time: monthly by file type, 2022-03 to 2024-05');
    await click(page, 'line', 'data-granularity', 'yearly');
    await click(page, 'line', 'data-dimension', 'author');
    expect((await chart(page, 'line')).ariaLabel).toBe(
      'Surviving lines over time: yearly by author, 2022 to 2024 (the last year is incomplete)',
    );
    expect((await chart(page, 'stacked')).ariaLabel).toBe('Composition over time: monthly by file type, 2022-03 to 2024-05');
  });

  it('tells every line series apart by colour and dash, not colour alone (review F-22)', async () => {
    await click(page, 'line', 'data-dimension', 'author');
    const { styles } = await chart(page, 'line');
    expect(new Set(styles).size).toBe(styles.length);
    expect(new Set(styles.map((st) => st.split(' ')[1])).size).toBeGreaterThan(1);
  });

  it('shows each line series\' dash in the legend, not a filled box (review G-09)', async () => {
    await click(page, 'line', 'data-dimension', 'author');
    const items = await page.evaluate(() =>
      (globalThis as unknown as PageGlobals).lccCharts.line?.legend.legendItems.map((i) => ({
        pointStyle: i.pointStyle,
        lineDash: JSON.stringify(i.lineDash ?? []),
        stroke: i.strokeStyle,
      })),
    );
    expect(items?.length).toBeGreaterThan(4);
    for (const item of items ?? []) expect(item.pointStyle).toBe('line');
    expect(new Set(items?.map((i) => i.lineDash)).size).toBeGreaterThan(1);
    expect(new Set(items?.map((i) => `${i.stroke ?? ''} ${i.lineDash}`)).size).toBe(items?.length);
  });

  it('logs no error and opens no dialog on a fresh load', async () => {
    await expectInert(page, seen);
  });
});

describe('report in a browser: injected content is inert (AC-16b)', () => {
  let cleanupOrigin: () => void;
  let page: Page;
  let seen: Observed;

  beforeAll(async () => {
    const fixture = buildInjectionClone(work);
    cleanupOrigin = fixture.cleanup;
    ({ page, seen } = await open(generate(fixture.root, 'inject.html')));
  });
  afterAll(async () => {
    await page.context().close();
    cleanupOrigin();
  });
  afterEach(async () => {
    await expectInert(page, seen);
  });

  it('shows hostile values exactly as written', async () => {
    const authorTable = (await page.locator('#by-author table').innerText()).replace(/\s+/g, ' ');
    expect(authorTable).toContain(INJECTION.name.replace('\u2028', ' '));
    expect(authorTable).toContain(INJECTION.email);
    expect(await page.locator('#by-file-type table').innerText()).toContain(INJECTION.ext);
    expect(await page.locator('header').innerText()).toContain(INJECTION.rootTail);
    expect(await chart(page, 'line').then((c) => c.datasets)).toContain(INJECTION.ext);
  });

  it('runs nothing from the repository: no injected element, canary unset, no dialog, no CSP violation', async () => {
    expect(await page.locator('img').count()).toBe(0);
    expect(await page.locator('script').count()).toBe(3);
    expect(await page.evaluate(() => (globalThis as unknown as PageGlobals).pwned)).toBeUndefined();
    expect(seen.dialogs).toEqual([]);
    expect(seen.pageErrors).toEqual([]);
    expect(seen.consoleErrors).toEqual([]);
    expect(seen.external).toEqual([]);
    expect(await page.evaluate(() => (globalThis as unknown as PageGlobals).__csp)).toEqual([]);
  });
});

describe('report in a browser: same-name authors (review F-17)', () => {
  let repo: TempRepo;
  let page: Page;
  let seen: Observed;

  beforeAll(async () => {
    repo = buildSameNameRepo();
    ({ page, seen } = await open(generate(repo.dir, 'same-name.html')));
  });
  afterAll(async () => {
    await page.context().close();
    repo.cleanup();
  });
  // Every test here is checked for inertness too, including after the switch to authors (review H-17).
  afterEach(async () => {
    await expectInert(page, seen);
  });

  it('shows distinct legend labels for two people called Sam and for a person called Others', async () => {
    await click(page, 'line', 'data-dimension', 'author');
    expect((await chart(page, 'line')).datasets).toEqual([
      'Sam <sam.one@example.test>',
      'Sam <sam.two@example.test>',
      'Others <others@example.test>',
    ]);
  });
});

describe('report in a browser: nothing counted (review F-18)', () => {
  let repo: TempRepo;
  let page: Page;
  let seen: Observed;

  beforeAll(async () => {
    repo = buildNothingCountedRepo();
    ({ page, seen } = await open(generate(repo.dir, 'empty.html'), false));
  });
  afterAll(async () => {
    await page.context().close();
    repo.cleanup();
  });
  afterEach(async () => {
    await expectInert(page, seen);
  });

  it('shows the explanation instead of charts, with no error', async () => {
    expect(await page.locator('#no-data').innerText()).toContain('No counted lines anywhere in the analysed history');
    expect(await page.locator('canvas').count()).toBe(0);
    expect(await page.locator('#settings').isVisible()).toBe(true);
    expect(seen.pageErrors).toEqual([]);
    expect(seen.consoleErrors).toEqual([]);
    expect(seen.external).toEqual([]);
  });
});
