/**
 * git's own binary judgement (sad.md §8 Counted entries). Each path is judged on its content at the
 * sample point alone — a numstat from the empty tree — so a file that turns from binary to text,
 * or from a symlink into a binary file, is judged on what it is now (review F-01). The numstat runs
 * from an empty work tree with attributes read from the commit being sampled, so an uncommitted
 * `.gitattributes` never counts (AC-21).
 */
import { devNull } from 'node:os';

import type { CommitSha, RelPath } from '../shared/types.js';
import { runGit, streamGit } from './run.js';

/** The empty tree's object name in this repository's hash format. */
export async function emptyTreeSha(root: string): Promise<string> {
  return (await runGit(['hash-object', '-t', 'tree', devNull], { cwd: root })).trim();
}

/** Keeps one git command line well under every platform's argument limit. */
const MAX_PATHSPEC_CHARS = 64 * 1024;

function chunks(paths: readonly RelPath[]): RelPath[][] {
  const out: RelPath[][] = [];
  let current: RelPath[] = [];
  let size = 0;
  for (const p of paths) {
    if (current.length > 0 && size + p.length > MAX_PATHSPEC_CHARS) {
      out.push(current);
      current = [];
      size = 0;
    }
    current.push(p);
    size += p.length + 1;
  }
  if (current.length > 0) out.push(current);
  return out;
}

/**
 * Paths that git judges binary at `sha`, among `paths` (every path when undefined). Pathspecs are
 * literal, so a name with `*` or `:` never widens the match.
 */
export async function binaryPaths(
  root: string,
  sha: CommitSha,
  paths: readonly RelPath[] | undefined,
  emptyWorkTree: string,
): Promise<Set<RelPath>> {
  const binary = new Set<RelPath>();
  if (paths?.length === 0) return binary;
  const gitDir = (await runGit(['rev-parse', '--absolute-git-dir'], { cwd: root })).trim();
  const emptyTree = await emptyTreeSha(root);
  for (const pathspecs of paths === undefined ? [[]] : chunks(paths)) {
    await streamGit(
      [
        '--literal-pathspecs',
        `--attr-source=${sha}`,
        'diff',
        '--numstat',
        '-z',
        '--no-renames',
        '--no-textconv',
        '--no-ext-diff',
        emptyTree,
        sha,
        '--',
        ...pathspecs,
      ],
      { cwd: emptyWorkTree, env: { GIT_DIR: gitDir, GIT_WORK_TREE: emptyWorkTree }, separator: '\0' },
      (record) => {
        const m = /^(-|\d+)\t(-|\d+)\t([\s\S]*)$/.exec(record.replace(/^\n+/, ''));
        if (m !== null && m[1] === '-' && m[2] === '-' && m[3] !== undefined) binary.add(m[3]);
      },
    );
  }
  return binary;
}
