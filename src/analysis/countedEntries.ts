/**
 * Which tree entries are counted (sad.md §8 Counted entries; ADR-0004): regular files only,
 * minus ignore-pattern matches, git-binary files and LFS pointers.
 */
import ignore from 'ignore';

import type { RelPath } from '../shared/types.js';

/** One `git ls-tree` entry at a sample point. */
export interface TreeEntry {
  readonly mode: string;
  readonly path: RelPath;
}

/** True when a repo-relative POSIX path matches an ignore pattern. */
export type IgnoreMatcher = (path: RelPath) => boolean;

const REGULAR_FILE_MODES = new Set(['100644', '100755']);

/** One case-sensitive matcher over every pattern in effect, built once per run. */
export function buildIgnoreMatcher(patterns: readonly string[]): IgnoreMatcher {
  const ig = ignore({ ignorecase: false }).add([...patterns]);
  return (path) => ig.ignores(path);
}

export interface CountedContext {
  readonly matcher: IgnoreMatcher;
  /** Paths git's own numstat judges binary. */
  readonly binary: ReadonlySet<RelPath>;
  /** Paths whose blob is a large-file-storage pointer. */
  readonly lfsPointers: ReadonlySet<RelPath>;
}

export function isCounted(entry: TreeEntry, ctx: CountedContext): boolean {
  return (
    REGULAR_FILE_MODES.has(entry.mode) &&
    !ctx.matcher(entry.path) &&
    !ctx.binary.has(entry.path) &&
    !ctx.lfsPointers.has(entry.path)
  );
}
