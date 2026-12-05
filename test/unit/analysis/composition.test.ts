import { describe, expect, it } from 'vitest';

import { assertTotals, composeAt, type CountedPath } from '../../../src/analysis/composition.js';
import { AppError } from '../../../src/shared/errors.js';

const AUTHOR: Record<string, string> = { c1: 'a@example.test', c2: 'b@example.test', c3: 'a@example.test' };
const authorOf = (sha: string): string => {
  const key = AUTHOR[sha];
  if (key === undefined) throw new Error(`no author for ${sha}`);
  return key;
};

const entries: CountedPath[] = [
  { path: 'src/a.ts', fileType: '.ts', counts: new Map([['c1', 10], ['c2', 5]]) },
  { path: 'src/b.ts', fileType: '.ts', counts: new Map([['c3', 3]]) },
  { path: 'README.md', fileType: '.md', counts: new Map([['c2', 7]]) },
  { path: 'Makefile', fileType: '(no extension)', counts: new Map([['c1', 0]]) },
];

describe('analysis/composition — composeAt (AC-04)', () => {
  it('sums lines per file type and per author with equal totals', () => {
    const comp = composeAt(entries, authorOf);
    expect(comp.total).toBe(25);
    expect(Object.fromEntries(comp.byFileType)).toEqual({ '.ts': 18, '.md': 7, '(no extension)': 0 });
    expect(Object.fromEntries(comp.byAuthor)).toEqual({ 'a@example.test': 13, 'b@example.test': 12 });
    const sum = (m: ReadonlyMap<string, number>) => [...m.values()].reduce((s, n) => s + n, 0);
    expect(sum(comp.byFileType)).toBe(comp.total);
    expect(sum(comp.byAuthor)).toBe(comp.total);
    expect(() => assertTotals(comp, '2024-03')).not.toThrow();
  });

  it('gives all-zero totals for a point with no counted files', () => {
    const comp = composeAt([], authorOf);
    expect(comp.total).toBe(0);
    expect(comp.byFileType.size).toBe(0);
    expect(comp.byAuthor.size).toBe(0);
    expect(() => assertTotals(comp, '2024-03')).not.toThrow();
  });

  it('throws a plain Error for a commit with no author mapping', () => {
    const bad: CountedPath[] = [{ path: 'x.ts', fileType: '.ts', counts: new Map([['unknown', 1]]) }];
    expect(() => composeAt(bad, authorOf)).toThrow(Error);
    try {
      composeAt(bad, authorOf);
    } catch (err) {
      expect(err).not.toBeInstanceOf(AppError);
    }
  });
});

describe('analysis/composition — assertTotals', () => {
  it('raises TOTALS_MISMATCH with the cli.md §6 message', () => {
    const broken = {
      byFileType: new Map([['.ts', 10]]),
      byAuthor: new Map([['a@example.test', 9]]),
      total: 11,
    };
    let err: unknown;
    try {
      assertTotals(broken, '2024-03');
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).code).toBe('TOTALS_MISMATCH');
    expect((err as AppError).message).toBe(
      'internal error: totals differ at 2024-03 (file types 10, authors 9, overall 11); no report written',
    );
  });
});
