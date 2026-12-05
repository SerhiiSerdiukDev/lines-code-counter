/**
 * The four precomputed chart views (ADR-0006; contracts/cli.md §9.2–§9.3). The browser only
 * selects among them; every rule an AC depends on lives here.
 */
import { AppError } from '../shared/errors.js';
import type { AuthorKey } from '../shared/types.js';
import type { Composition } from './composition.js';
import { largestFirst } from './tables.js';

export type Granularity = 'monthly' | 'yearly';
export type Dimension = 'fileType' | 'author';

export interface Series {
  /** File type, author key, or `(others)`. */
  readonly key: string;
  /** File type, author display name, or `Others`. */
  readonly label: string;
  readonly isOthers: boolean;
  /** One whole number ≥ 0 per period. */
  readonly values: readonly number[];
}

export interface ChartView {
  readonly granularity: Granularity;
  readonly dimension: Dimension;
  /** Ascending, contiguous: `YYYY-MM` or `YYYY`, UTC. */
  readonly periods: readonly string[];
  /** ≤ 11: the ten largest at the latest period, then «others» only when there are more. */
  readonly series: readonly Series[];
  /** Surviving lines per period. */
  readonly totals: readonly number[];
  /** Yearly only: the last year ends before December. */
  readonly incompleteLastPeriod: boolean;
}

export interface ChartViews {
  readonly monthlyFileType: ChartView;
  readonly monthlyAuthor: ChartView;
  readonly yearlyFileType: ChartView;
  readonly yearlyAuthor: ChartView;
}

/** The composition at one monthly sample point. */
export interface MonthComposition {
  /** `YYYY-MM`. */
  readonly month: string;
  readonly composition: Composition;
}

export const MAX_SERIES = 10;
export const OTHERS_KEY = '(others)';
export const OTHERS_LABEL = 'Others';

interface Period {
  readonly label: string;
  readonly composition: Composition;
}

/** Each year's value is its December point, or the last point for the final year — never a sum. */
function yearlyPeriods(points: readonly MonthComposition[]): { periods: Period[]; incomplete: boolean } {
  const lastOfYear = new Map<string, MonthComposition>();
  for (const p of points) lastOfYear.set(p.month.slice(0, 4), p);
  const periods = [...lastOfYear].map(([year, p]) => ({ label: year, composition: p.composition }));
  const last = points.at(-1);
  return { periods, incomplete: last !== undefined && !last.month.endsWith('-12') };
}

function buildView(
  granularity: Granularity,
  dimension: Dimension,
  periods: readonly Period[],
  incompleteLastPeriod: boolean,
  labelOf: (key: string) => string,
): ChartView {
  const valuesAt = (p: Period): ReadonlyMap<string, number> =>
    dimension === 'fileType' ? p.composition.byFileType : p.composition.byAuthor;

  const keys = new Set<string>();
  for (const p of periods) for (const key of valuesAt(p).keys()) keys.add(key);
  const latest = periods.at(-1);
  const ranked = [...keys]
    .map((key): [string, number] => [key, latest === undefined ? 0 : (valuesAt(latest).get(key) ?? 0)])
    .sort(largestFirst)
    .map(([key]) => key);

  const valuesOf = (key: string): number[] => periods.map((p) => valuesAt(p).get(key) ?? 0);
  const named = ranked.length > MAX_SERIES ? ranked.slice(0, MAX_SERIES) : ranked;
  const series: Series[] = named.map((key) => ({ key, label: labelOf(key), isOthers: false, values: valuesOf(key) }));
  if (ranked.length > MAX_SERIES) {
    const rest = ranked.slice(MAX_SERIES);
    series.push({
      key: OTHERS_KEY,
      label: OTHERS_LABEL,
      isOthers: true,
      values: periods.map((p) => rest.reduce((s, key) => s + (valuesAt(p).get(key) ?? 0), 0)),
    });
  }

  return {
    granularity,
    dimension,
    periods: periods.map((p) => p.label),
    series,
    totals: periods.map((p) => p.composition.total),
    incompleteLastPeriod,
  };
}

/** Builds the four views from the monthly sample points (oldest → newest). */
export function buildViews(
  points: readonly MonthComposition[],
  authors: ReadonlyMap<AuthorKey, { readonly name: string }>,
): ChartViews {
  const fileTypeLabel = (key: string): string => key;
  const authorLabel = (key: string): string => {
    const person = authors.get(key);
    if (person === undefined) throw new Error(`no person for author key ${key}`);
    return person.name;
  };
  const monthly = points.map((p) => ({ label: p.month, composition: p.composition }));
  const yearly = yearlyPeriods(points);
  const views: ChartViews = {
    monthlyFileType: buildView('monthly', 'fileType', monthly, false, fileTypeLabel),
    monthlyAuthor: buildView('monthly', 'author', monthly, false, authorLabel),
    yearlyFileType: buildView('yearly', 'fileType', yearly.periods, yearly.incomplete, fileTypeLabel),
    yearlyAuthor: buildView('yearly', 'author', yearly.periods, yearly.incomplete, authorLabel),
  };
  checkViewTotals(views);
  return views;
}

function seriesSum(view: ChartView, i: number): number {
  return view.series.reduce((s, series) => s + (series.values[i] ?? 0), 0);
}

/** D4: per period, Σ file-type series = Σ author series = total. Throws TOTALS_MISMATCH. */
export function checkViewTotals(views: ChartViews): void {
  const pairs: [ChartView, ChartView][] = [
    [views.monthlyFileType, views.monthlyAuthor],
    [views.yearlyFileType, views.yearlyAuthor],
  ];
  for (const [byType, byAuthor] of pairs) {
    byType.periods.forEach((period, i) => {
      const a = seriesSum(byType, i);
      const b = seriesSum(byAuthor, i);
      const c = byType.totals[i] ?? 0;
      if (a !== c || b !== c || byAuthor.totals[i] !== c || byAuthor.periods[i] !== period) {
        throw new AppError(
          'TOTALS_MISMATCH',
          `internal error: totals differ at ${period} (file types ${a}, authors ${b}, overall ${c}); no report written`,
        );
      }
    });
  }
}
