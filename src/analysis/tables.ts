/** Current-composition tables by file type and by author (AC-03). */
import type { AuthorKey } from '../shared/types.js';
import type { Composition } from './composition.js';

export interface TableRow {
  readonly key: string;
  /** File type, or the author's display name. */
  readonly label: string;
  /** Author rows only. */
  readonly email?: string;
  readonly lines: number;
  /** Exact ratio lines / total in [0, 1]; 0 when the total is 0. */
  readonly share: number;
}

export interface Tables {
  readonly byFileType: readonly TableRow[];
  readonly byAuthor: readonly TableRow[];
  readonly total: number;
}

/** Deterministic order: larger value first, ties by key ascending (sad.md §8 Determinism). */
export function largestFirst(a: readonly [string, number], b: readonly [string, number]): number {
  if (a[1] !== b[1]) return b[1] - a[1];
  return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
}

export function buildTables(
  composition: Composition,
  authors: ReadonlyMap<AuthorKey, { readonly name: string; readonly email: string }>,
): Tables {
  const { total } = composition;
  const share = (lines: number): number => (total === 0 ? 0 : lines / total);

  const byFileType = [...composition.byFileType]
    .sort(largestFirst)
    .map(([key, lines]): TableRow => ({ key, label: key, lines, share: share(lines) }));

  const byAuthor = [...composition.byAuthor].sort(largestFirst).map(([key, lines]): TableRow => {
    const person = authors.get(key);
    if (person === undefined) throw new Error(`no person for author key ${key}`);
    return { key, label: person.name, email: person.email, lines, share: share(lines) };
  });

  return { byFileType, byAuthor, total };
}
