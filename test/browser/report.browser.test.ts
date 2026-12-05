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
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliEntry } from '../helpers/buildCli.js';
import { buildInjectionClone, buildManyAuthorsRepo, INJECTION } from '../helpers/fixtures.js';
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
      data: { labels: string[]; datasets: { label: string; data: number[] }[] };
      options: { scales: { x?: { stacked?: boolean }; y?: { stacked?: boolean } } };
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
async function open(file: string): Promise<{ page: Page; seen: Observed }> {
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
  await page.waitForFunction(() => 'lccCharts' in globalThis);
  return { page, seen };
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
    };
  }, name);
}

const click = (page: Page, name: string, attr: string, value: string) =>
  page.click(`.controls[data-chart="${name}"] button[${attr}="${value}"]`);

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
    expect((await chart(page, 'line')).view).toBe('monthlyAuthor');
  });

  it('logs no error and opens no dialog', async () => {
    expect(seen.consoleErrors).toEqual([]);
    expect(seen.pageErrors).toEqual([]);
    expect(seen.dialogs).toEqual([]);
    expect(await page.evaluate(() => (globalThis as unknown as PageGlobals).__csp)).toEqual([]);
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
