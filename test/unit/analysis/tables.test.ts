import { describe, expect, it } from 'vitest';

import { buildTables } from '../../../src/analysis/tables.js';

const authors = new Map([
  ['a@example.test', { name: 'Test User', email: 'A@example.test' }],
  ['b@example.test', { name: 'Other User', email: 'b@example.test' }],
  ['c@example.test', { name: 'Third User', email: 'c@example.test' }],
]);

describe('analysis/tables — buildTables (AC-03)', () => {
  it('orders rows largest first with counts and exact shares', () => {
    const tables = buildTables(
      {
        byFileType: new Map([['.md', 20], ['.ts', 60], ['.css', 20]]),
        byAuthor: new Map([['b@example.test', 30], ['a@example.test', 50], ['c@example.test', 20]]),
        total: 100,
      },
      authors,
    );
    expect(tables.total).toBe(100);
    expect(tables.byFileType).toEqual([
      { key: '.ts', label: '.ts', lines: 60, share: 0.6 },
      { key: '.css', label: '.css', lines: 20, share: 0.2 },
      { key: '.md', label: '.md', lines: 20, share: 0.2 },
    ]);
    expect(tables.byAuthor).toEqual([
      { key: 'a@example.test', label: 'Test User', email: 'A@example.test', lines: 50, share: 0.5 },
      { key: 'b@example.test', label: 'Other User', email: 'b@example.test', lines: 30, share: 0.3 },
      { key: 'c@example.test', label: 'Third User', email: 'c@example.test', lines: 20, share: 0.2 },
    ]);
  });

  it('orders equal authors by key ascending', () => {
    const tables = buildTables(
      { byFileType: new Map([['.ts', 20]]), byAuthor: new Map([['c@example.test', 10], ['b@example.test', 10]]), total: 20 },
      authors,
    );
    expect(tables.byAuthor.map((r) => r.key)).toEqual(['b@example.test', 'c@example.test']);
  });

  it('gives share 0, never NaN, for a zero total', () => {
    const tables = buildTables(
      { byFileType: new Map([['.ts', 0]]), byAuthor: new Map([['a@example.test', 0]]), total: 0 },
      authors,
    );
    expect(tables.byFileType[0]?.share).toBe(0);
    expect(tables.byAuthor[0]?.share).toBe(0);
  });

  it('throws for an author key with no person', () => {
    expect(() =>
      buildTables({ byFileType: new Map(), byAuthor: new Map([['nobody@example.test', 1]]), total: 1 }, authors),
    ).toThrow(Error);
  });
});
