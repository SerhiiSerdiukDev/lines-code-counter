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
  /**
   * ≤ 11 (D5): keys present at the latest period by their value there, then keys gone by then by
   * their peak value, ten at most; «others» last, holding the rest, only when there is a rest.
   */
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

/** Plain label plus the longer form used when the plain one is ambiguous. */
interface Labels {
  readonly plain: string;
  readonly qualified: string;
}

/**
 * A series' plain label, or its qualified form when another series shares the plain label or the
 * label is «Others» (review F-17), so the legend never shows two identical names.
 */
function distinctLabels(keys: readonly string[], labelOf: (key: string) => Labels): string[] {
  const labels = keys.map(labelOf);
  const uses = new Map<string, number>();
  for (const { plain } of labels) uses.set(plain, (uses.get(plain) ?? 0) + 1);
  return labels.map(({ plain, qualified }) => ((uses.get(plain) ?? 0) > 1 || plain === OTHERS_LABEL ? qualified : plain));
}

function buildView(
  granularity: Granularity,
  dimension: Dimension,
  periods: readonly Period[],
  incompleteLastPeriod: boolean,
  labelOf: (key: string) => Labels,
): ChartView {
  const valuesAt = (p: Period): ReadonlyMap<string, number> =>
    dimension === 'fileType' ? p.composition.byFileType : p.composition.byAuthor;

  const valuesOf = (key: string): number[] => periods.map((p) => valuesAt(p).get(key) ?? 0);
  const keys = new Set<string>();
  for (const p of periods) for (const key of valuesAt(p).keys()) keys.add(key);
  const latest = periods.at(-1);
  const current: [string, number][] = [];
  const departed: [string, number][] = [];
  for (const key of keys) {
    const now = latest === undefined ? 0 : (valuesAt(latest).get(key) ?? 0);
    if (now > 0) current.push([key, now]);
    else departed.push([key, Math.max(0, ...valuesOf(key))]);
  }
  const ranked = [...current.sort(largestFirst), ...departed.sort(largestFirst)].map(([key]) => key);

  const named = ranked.length > MAX_SERIES ? ranked.slice(0, MAX_SERIES) : ranked;
  const labels = distinctLabels(named, labelOf);
  const series: Series[] = named.map((key, i) => ({ key, label: labels[i] ?? key, isOthers: false, values: valuesOf(key) }));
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
  authors: ReadonlyMap<AuthorKey, { readonly name: string; readonly email: string }>,
): ChartViews {
  const fileTypeLabel = (key: string): Labels => ({ plain: key, qualified: key });
  const authorLabel = (key: string): Labels => {
    const person = authors.get(key);
    if (person === undefined) throw new Error(`no person for author key ${key}`);
    return { plain: person.name, qualified: `${person.name} <${person.email}>` };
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
