/**
 * git's own binary judgement (sad.md §8 Counted entries). Each path is judged on its content at the
 * sample point alone — a numstat from the empty tree — so a file that turns from binary to text,
 * or from a symlink into a binary file, is judged on what it is now (review F-01). The numstat runs
 * from an empty work tree with attributes read from the commit being sampled, so an uncommitted
 * `.gitattributes` never counts (AC-21). It also runs against a shadow git directory that borrows
 * the repository's objects, so neither `.git/info/attributes` nor a repository-local
 * `core.attributesFile` can change the judgement (review G-06).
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

const shadows = new Map<string, Promise<string>>();

/**
 * A git directory inside the run's empty work tree that holds no configuration, no `info/` and no
 * refs, and reads the repository's objects through `objects/info/alternates`. Made once per run.
 */
function shadowGitDir(root: string, emptyWorkTree: string): Promise<string> {
  const key = `${emptyWorkTree}\0${root}`;
  let made = shadows.get(key);
  if (made === undefined) {
    made = (async () => {
      const lines = (await runGit(['rev-parse', '--path-format=absolute', '--git-common-dir', '--show-object-format'], { cwd: root }))
        .trim()
        .split('\n');
      const [commonDir = '', format = 'sha1'] = lines;
      const dir = join(emptyWorkTree, '.lcc-shadow-git');
      mkdirSync(join(dir, 'objects', 'info'), { recursive: true });
      mkdirSync(join(dir, 'refs'), { recursive: true });
      writeFileSync(join(dir, 'HEAD'), 'ref: refs/heads/lcc\n');
      writeFileSync(
        join(dir, 'config'),
        format === 'sha1'
          ? '[core]\n\trepositoryformatversion = 0\n'
          : `[core]\n\trepositoryformatversion = 1\n[extensions]\n\tobjectformat = ${format}\n`,
      );
      writeFileSync(join(dir, 'objects', 'info', 'alternates'), `${join(commonDir, 'objects')}\n`);
      return dir;
    })();
    made.catch(() => shadows.delete(key));
    shadows.set(key, made);
  }
  return made;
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
  const gitDir = await shadowGitDir(root, emptyWorkTree);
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
