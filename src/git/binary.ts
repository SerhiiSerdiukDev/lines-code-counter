/**
 * git's own binary judgement for new or changed paths (sad.md §8 Counted entries). The numstat
 * runs from an empty work tree with attributes read from the commit being sampled, so an
 * uncommitted `.gitattributes` never counts (AC-21).
 */
import { devNull } from 'node:os';

import type { CommitSha, RelPath } from '../shared/types.js';
import { runGit, streamGit } from './run.js';

/** The empty tree's object name in this repository's hash format. */
export async function emptyTreeSha(root: string): Promise<string> {
  return (await runGit(['hash-object', '-t', 'tree', devNull], { cwd: root })).trim();
}

/** Paths that `fromSha → toSha` adds or changes and that git judges binary at `toSha`. */
export async function binaryPaths(
  root: string,
  fromSha: string,
  toSha: CommitSha,
  emptyWorkTree: string,
): Promise<Set<RelPath>> {
  const gitDir = (await runGit(['rev-parse', '--absolute-git-dir'], { cwd: root })).trim();
  const binary = new Set<RelPath>();
  await streamGit(
    [`--attr-source=${toSha}`, 'diff', '--numstat', '-z', '--no-renames', '--no-textconv', '--no-ext-diff', '--diff-filter=AM', fromSha, toSha, '--'],
    { cwd: emptyWorkTree, env: { GIT_DIR: gitDir, GIT_WORK_TREE: emptyWorkTree }, separator: '\0' },
    (record) => {
      const m = /^(-|\d+)\t(-|\d+)\t([\s\S]*)$/.exec(record.replace(/^\n+/, ''));
      if (m !== null && m[1] === '-' && m[2] === '-' && m[3] !== undefined) binary.add(m[3]);
    },
  );
  return binary;
}
