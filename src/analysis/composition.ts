/**
 * Composition at one sample point (AC-04): surviving lines per file type and per author,
 * plus the totals invariant (sad.md §8).
 */
import { AppError } from '../shared/errors.js';
import type { AuthorKey, CommitSha, RelPath } from '../shared/types.js';

/** A counted path at a sample point with its blame result: commit → surviving lines. */
export interface CountedPath {
  readonly path: RelPath;
  readonly fileType: string;
  readonly counts: ReadonlyMap<CommitSha, number>;
}

export interface Composition {
  readonly byFileType: ReadonlyMap<string, number>;
  readonly byAuthor: ReadonlyMap<AuthorKey, number>;
  readonly total: number;
}

function add<K>(map: Map<K, number>, key: K, n: number): void {
  map.set(key, (map.get(key) ?? 0) + n);
}

/** `authorOf` must know every commit; an unknown one is a programming error and throws. */
export function composeAt(entries: Iterable<CountedPath>, authorOf: (sha: CommitSha) => AuthorKey): Composition {
  const byFileType = new Map<string, number>();
  const byAuthor = new Map<AuthorKey, number>();
  let total = 0;
  for (const entry of entries) {
    for (const [sha, lines] of entry.counts) {
      add(byFileType, entry.fileType, lines);
      add(byAuthor, authorOf(sha), lines);
      total += lines;
    }
  }
  return { byFileType, byAuthor, total };
}

function sum(values: Iterable<number>): number {
  let s = 0;
  for (const v of values) s += v;
  return s;
}

/** Throws TOTALS_MISMATCH unless file-type total = author total = overall total. */
export function assertTotals(composition: Composition, period: string): void {
  const fileTypes = sum(composition.byFileType.values());
  const authors = sum(composition.byAuthor.values());
  if (fileTypes !== composition.total || authors !== composition.total) {
    throw new AppError(
      'TOTALS_MISMATCH',
      `internal error: totals differ at ${period} (file types ${fileTypes}, authors ${authors}, overall ${composition.total}); no report written`,
    );
  }
}
