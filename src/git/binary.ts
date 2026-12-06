/**
 * git's own binary judgement (sad.md §8 Counted entries). Each path is judged on its content at the
 * sample point alone — a numstat from the empty tree — so a file that turns from binary to text,
 * or from a symlink into a binary file, is judged on what it is now (review F-01). The numstat runs
 * from an empty work tree with attributes read from the commit being sampled, so an uncommitted
 * `.gitattributes` never counts (AC-21). It also runs against a shadow git directory that borrows
 * the repository's objects, so neither `.git/info/attributes` nor a repository-local
 * `core.attributesFile` can change the judgement (review G-06), while the repository's own
 * `core.bigFileThreshold` and `diff.<driver>.binary` still do (review H-03).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { devNull } from 'node:os';
import { join } from 'node:path';

import type { CommitSha, RelPath } from '../shared/types.js';
import { runGit, streamGit } from './run.js';

/** The empty tree's object name in this repository's hash format. */
export async function emptyTreeSha(root: string): Promise<string> {
  return (await runGit(['hash-object', '-t', 'tree', devNull], { cwd: root })).trim();
}

/** A shadow git directory and the empty work tree it sits in, made once per run by the caller. */
export interface ShadowGitDir {
  readonly gitDir: string;
  readonly workTree: string;
}

/** The repository-local keys that still decide what is binary (sad.md §8, review H-03). */
const BINARY_KEYS = String.raw`^(core\.bigfilethreshold|diff\..+\.binary)$`;

/**
 * Makes a git directory inside the run's empty work tree that holds no `info/` and no refs, and
 * reads the repository's objects through `objects/info/alternates`. Its configuration holds the
 * object format plus the repository's own `core.bigFileThreshold` and `diff.<driver>.binary`
 * values, so only `.git/info/attributes` and a local `core.attributesFile` are shut out (review
 * G-06, H-03). The caller makes one per run and removes it with the work tree (review H-15).
 */
export async function createShadowGitDir(root: string, commonDir: string, emptyWorkTree: string): Promise<ShadowGitDir> {
  const format = (await runGit(['rev-parse', '--show-object-format'], { cwd: root })).trim() || 'sha1';
  const keys: [string, string][] = [];
  await streamGit(['config', '-z', '--get-regexp', BINARY_KEYS], { cwd: root, separator: '\0', okExitCodes: [1] }, (record) => {
    const newline = record.indexOf('\n');
    if (newline > 0) keys.push([record.slice(0, newline), record.slice(newline + 1)]);
  });
  const gitDir = join(emptyWorkTree, '.lcc-shadow-git');
  mkdirSync(join(gitDir, 'objects', 'info'), { recursive: true });
  mkdirSync(join(gitDir, 'refs'), { recursive: true });
  writeFileSync(join(gitDir, 'HEAD'), 'ref: refs/heads/lcc\n');
  writeFileSync(
    join(gitDir, 'config'),
    format === 'sha1'
      ? '[core]\n\trepositoryformatversion = 0\n'
      : `[core]\n\trepositoryformatversion = 1\n[extensions]\n\tobjectformat = ${format}\n`,
  );
  writeFileSync(join(gitDir, 'objects', 'info', 'alternates'), `${join(commonDir, 'objects')}\n`);
  for (const [key, value] of keys) {
    await runGit(['config', '--file', join(gitDir, 'config'), '--replace-all', key, value], { cwd: emptyWorkTree });
  }
  return { gitDir, workTree: emptyWorkTree };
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
  shadow: ShadowGitDir,
): Promise<Set<RelPath>> {
  const binary = new Set<RelPath>();
  if (paths?.length === 0) return binary;
  const { gitDir, workTree: emptyWorkTree } = shadow;
  const emptyTree = await emptyTreeSha(root);
  for (const pathspecs of paths === undefined ? [[]] : chunks(paths)) {
    await streamGit(
      [
        '-c',
        `core.attributesFile=${devNull}`,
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
