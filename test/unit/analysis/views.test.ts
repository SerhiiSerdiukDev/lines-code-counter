import { describe, expect, it } from 'vitest';

import type { Composition } from '../../../src/analysis/composition.js';
import { buildViews, checkViewTotals, type ChartView, type ChartViews, type MonthComposition } from '../../../src/analysis/views.js';
import { AppError } from '../../../src/shared/errors.js';

function comp(byFileType: Record<string, number>, byAuthor: Record<string, number>): Composition {
  const total = Object.values(byFileType).reduce((s, n) => s + n, 0);
  return { byFileType: new Map(Object.entries(byFileType)), byAuthor: new Map(Object.entries(byAuthor)), total };
}

const all = (v: ChartViews): ChartView[] => [v.monthlyFileType, v.monthlyAuthor, v.yearlyFileType, v.yearlyAuthor];

function months(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split('-').map(Number) as [number, number];
  for (;;) {
    const label = `${y}-${String(m).padStart(2, '0')}`;
    out.push(label);
    if (label === to) return out;
    m += 1;
    if (m === 13) {
      m = 1;
      y += 1;
    }
  }
}

/** Month i has i+1 lines of .ts by a@example.test, so every month's value is distinct. */
function growing(from: string, to: string): MonthComposition[] {
  return months(from, to).map((month, i) => ({ month, composition: comp({ '.ts': i + 1 }, { 'a@example.test': i + 1 }) }));
}

const AUTHORS = new Map(
  Array.from({ length: 15 }, (_, i) => [`u${String(i).padStart(2, '0')}@example.test`, { name: `User ${i}`, email: `u${i}@example.test` }]),
);
AUTHORS.set('a@example.test', { name: 'Test User', email: 'a@example.test' });

describe('analysis/views — buildViews', () => {
  it('D1: monthly periods are the sample months, contiguous (AC-08, AC-10)', () => {
    const views = buildViews(growing('2023-11', '2024-02'), AUTHORS);
    expect(views.monthlyFileType.periods).toEqual(['2023-11', '2023-12', '2024-01', '2024-02']);
    expect(views.monthlyAuthor.periods).toEqual(['2023-11', '2023-12', '2024-01', '2024-02']);
    expect(views.monthlyFileType.granularity).toBe('monthly');
    expect(views.monthlyFileType.dimension).toBe('fileType');
    expect(views.monthlyAuthor.dimension).toBe('author');
    expect(views.monthlyFileType.incompleteLastPeriod).toBe(false);
  });

  it('D2: a completed year takes its December value, never a sum (AC-09)', () => {
    const points = growing('2023-01', '2024-03'); // 2023-12 is index 11 → 12 lines
    const views = buildViews(points, AUTHORS);
    expect(views.yearlyFileType.periods).toEqual(['2023', '2024']);
    expect(views.yearlyFileType.totals[0]).toBe(12);
    expect(views.yearlyFileType.series[0]?.values[0]).toBe(12);
    expect(views.yearlyAuthor.totals[0]).toBe(12);
  });

  it('D2/D3: the last year ending before December takes HEAD and is marked incomplete (AC-09b)', () => {
    const views = buildViews(growing('2023-01', '2024-03'), AUTHORS);
    expect(views.yearlyFileType.totals[1]).toBe(15); // 2024-03 is index 14
    expect(views.yearlyFileType.incompleteLastPeriod).toBe(true);
    expect(views.yearlyAuthor.incompleteLastPeriod).toBe(true);
    expect(views.monthlyFileType.incompleteLastPeriod).toBe(false);
  });

  it('D3: HEAD in December is complete; a history starting in November is not marked', () => {
    const views = buildViews(growing('2022-11', '2023-12'), AUTHORS);
    expect(views.yearlyFileType.periods).toEqual(['2022', '2023']);
    expect(views.yearlyFileType.totals).toEqual([2, 14]);
    expect(views.yearlyFileType.incompleteLastPeriod).toBe(false);
  });

  it('D4: series sum to totals, and both dimensions share totals (AC-04, AC-12)', () => {
    const points: MonthComposition[] = [
      { month: '2024-01', composition: comp({ '.ts': 5, '.md': 2 }, { 'a@example.test': 4, 'u00@example.test': 3 }) },
      { month: '2024-02', composition: comp({ '.ts': 6, '.css': 1 }, { 'a@example.test': 7 }) },
    ];
    const views = buildViews(points, AUTHORS);
    for (const view of all(views)) {
      view.periods.forEach((_, i) => {
        const sum = view.series.reduce((s, series) => s + (series.values[i] ?? 0), 0);
        expect(sum).toBe(view.totals[i]);
      });
    }
    expect(views.monthlyFileType.totals).toEqual([7, 7]);
    expect(views.monthlyAuthor.totals).toEqual(views.monthlyFileType.totals);
    expect(views.yearlyAuthor.totals).toEqual(views.yearlyFileType.totals);
    // a key absent at a period carries 0 there
    const md = views.monthlyFileType.series.find((s) => s.key === '.md');
    expect(md?.values).toEqual([2, 0]);
  });

  it('D5: orders by the latest value, ties by key; labels authors by name', () => {
    const points: MonthComposition[] = [
      { month: '2024-01', composition: comp({ '.b': 9, '.a': 1, '.c': 1 }, { 'u01@example.test': 9, 'u00@example.test': 2 }) },
      { month: '2024-02', composition: comp({ '.b': 1, '.a': 3, '.c': 3 }, { 'u01@example.test': 1, 'u00@example.test': 6 }) },
    ];
    const views = buildViews(points, AUTHORS);
    expect(views.monthlyFileType.series.map((s) => s.key)).toEqual(['.a', '.c', '.b']);
    expect(views.monthlyAuthor.series.map((s) => [s.key, s.label, s.isOthers])).toEqual([
      ['u00@example.test', 'User 0', false],
      ['u01@example.test', 'User 1', false],
    ]);
    expect(views.monthlyFileType.series[0]).toEqual({ key: '.a', label: '.a', isOthers: false, values: [1, 3] });
  });

  it('D5: exactly ten entries give ten series and no others (AC-11)', () => {
    const ten = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`.t${i}`, i + 1]));
    const authors = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`u${String(i).padStart(2, '0')}@example.test`, i + 1]));
    const views = buildViews([{ month: '2024-01', composition: comp(ten, authors) }], AUTHORS);
    expect(views.monthlyFileType.series).toHaveLength(10);
    expect(views.monthlyFileType.series.some((s) => s.isOthers)).toBe(false);
    expect(views.monthlyAuthor.series).toHaveLength(10);
  });

  it('D5/D6: eleven or more entries give the ten largest at the latest period plus others (AC-11)', () => {
    const early = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`.t${String(i).padStart(2, '0')}`, 1]));
    early['.t00'] = 1000; // large early, gone by HEAD
    const late: Record<string, number> = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`.t${String(i).padStart(2, '0')}`, i + 10]));
    late['.t00'] = 0;
    const authorsEarly = { 'a@example.test': Object.values(early).reduce((s, n) => s + n, 0) };
    const authorsLate = { 'a@example.test': Object.values(late).reduce((s, n) => s + n, 0) };
    const views = buildViews(
      [
        { month: '2024-01', composition: comp(early, authorsEarly) },
        { month: '2024-02', composition: comp(late, authorsLate) },
      ],
      AUTHORS,
    );
    const series = views.monthlyFileType.series;
    expect(series).toHaveLength(11);
    expect(series.slice(0, 10).map((s) => s.key)).toEqual(['.t11', '.t10', '.t09', '.t08', '.t07', '.t06', '.t05', '.t04', '.t03', '.t02']);
    const others = series[10];
    expect(others).toEqual({ key: '(others)', label: 'Others', isOthers: true, values: [1000 + 1, 0 + 11] });
    for (const view of all(views)) expect(view.series.length).toBeLessThanOrEqual(11);
  });

  /** Authors `c0…c<n-1>` present at the latest period with c_i = 100 - i lines, plus `departed` gone by then. */
  function currentPlusDeparted(current: number, departedPeaks: Record<string, number[]>): MonthComposition[] {
    const now: Record<string, number> = Object.fromEntries(Array.from({ length: current }, (_, i) => [`c${String(i).padStart(2, '0')}@example.test`, 100 - i]));
    const periods = Math.max(1, ...Object.values(departedPeaks).map((v) => v.length));
    const points: MonthComposition[] = [];
    for (let p = 0; p < periods; p += 1) {
      const byAuthor = { ...now };
      for (const [key, values] of Object.entries(departedPeaks)) byAuthor[key] = values[p] ?? 0;
      const total = Object.values(byAuthor).reduce((a, b) => a + b, 0);
      points.push({ month: `2023-${String(p + 1).padStart(2, '0')}`, composition: comp({ '.ts': total }, byAuthor) });
    }
    const total = Object.values(now).reduce((a, b) => a + b, 0);
    points.push({ month: `2023-${String(periods + 1).padStart(2, '0')}`, composition: comp({ '.ts': total }, now) });
    return points;
  }
  const people = (keys: string[]) => new Map(keys.map((k) => [k, { name: k.split('@')[0] ?? k, email: k }]));
  const keysOf = (points: MonthComposition[]): string[] => [...new Set(points.flatMap((p) => [...p.composition.byAuthor.keys()]))];

  it('D5: current authors first, then departed ones by peak (ties by key), the rest in Others (review F-02)', () => {
    const points = currentPlusDeparted(8, {
      'd1@example.test': [3, 1],
      'd2@example.test': [10, 50],
      'd3@example.test': [7, 0],
      'd4@example.test': [50, 2],
    });
    const series = buildViews(points, people(keysOf(points))).monthlyAuthor.series;
    expect(series.map((s) => s.key)).toEqual([
      ...Array.from({ length: 8 }, (_, i) => `c0${i}@example.test`),
      'd2@example.test',
      'd4@example.test',
      '(others)',
    ]);
    expect(series.at(-1)?.values).toEqual([3 + 7, 1 + 0, 0]);
  });

  it('D5: departed authors fill free slots with no Others when everyone fits (review F-02)', () => {
    const points = currentPlusDeparted(3, { 'zz@example.test': [9], 'aa@example.test': [5] });
    const series = buildViews(points, people(keysOf(points))).monthlyAuthor.series;
    expect(series.map((s) => s.key)).toEqual(['c00@example.test', 'c01@example.test', 'c02@example.test', 'zz@example.test', 'aa@example.test']);
  });

  it('D5: with more than ten current authors no departed author takes a slot (review F-02)', () => {
    const points = currentPlusDeparted(11, { 'big@example.test': [10_000] });
    const series = buildViews(points, people(keysOf(points))).monthlyAuthor.series;
    expect(series.slice(0, 10).map((s) => s.key)).toEqual(Array.from({ length: 10 }, (_, i) => `c${String(i).padStart(2, '0')}@example.test`));
    expect(series[10]).toMatchObject({ key: '(others)', values: [10_000 + 90, 90] });
  });

  it('labels same-name authors and a real "Others" with their address (review F-17)', () => {
    const authors = new Map([
      ['s1@example.test', { name: 'Sam', email: 's1@example.test' }],
      ['s2@example.test', { name: 'Sam', email: 'S2@example.test' }],
      ['o@example.test', { name: 'Others', email: 'o@example.test' }],
      ['u@example.test', { name: 'Unique', email: 'u@example.test' }],
    ]);
    const views = buildViews(
      [{ month: '2024-01', composition: comp({ '.ts': 10 }, { 's1@example.test': 4, 's2@example.test': 3, 'o@example.test': 2, 'u@example.test': 1 }) }],
      authors,
    );
    expect(views.monthlyAuthor.series.map((s) => s.label)).toEqual(['Sam <s1@example.test>', 'Sam <S2@example.test>', 'Others <o@example.test>', 'Unique']);
  });
});

describe('analysis/views — checkViewTotals', () => {
  it('raises TOTALS_MISMATCH when the file-type and author views disagree at a period', () => {
    const views = buildViews(growing('2024-01', '2024-02'), AUTHORS);
    const broken = {
      ...views,
      monthlyAuthor: { ...views.monthlyAuthor, series: views.monthlyAuthor.series.map((s) => ({ ...s, values: s.values.map((v) => v + 1) })) },
    };
    let err: unknown;
    try {
      checkViewTotals(broken);
    } catch (e) {
      err = e;
    }
    expect((err as AppError).code).toBe('TOTALS_MISMATCH');
    expect((err as AppError).message).toBe(
      'internal error: totals differ at 2024-01 (file types 1, authors 2, overall 1); no report written',
    );
  });

  it('passes for views built from consistent compositions', () => {
    expect(() => checkViewTotals(buildViews(growing('2023-06', '2024-08'), AUTHORS))).not.toThrow();
  });
});
