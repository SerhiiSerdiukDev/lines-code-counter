/**
 * blame.ignoreRevsFile pinned to committed history (AC-21, AC-01; review F-10, G-02). Only the
 * analysed repository's own configuration can name the files (personal and system configuration
 * are off). Each named file's committed copy at HEAD is extracted to a run-owned temporary
 * folder; blame always drops the configured list first, so a missing or uncommitted
 * working-folder copy never counts.
 */
import { writeFileSync } from 'node:fs';
import { isAbsolute, join, posix, relative, sep } from 'node:path';

import type { CommitSha } from '../shared/types.js';
import { runGitBuffer, streamGit } from './run.js';

/**
 * Drops every ignore-revs file named by configuration. (`--ignore-revs-file=` with an empty name
 * does not: git keeps the list sorted, so the empty entry is processed before the configured one.)
 */
const CLEAR = '--no-ignore-revs-file';

/** How many symlinks are followed before a name is given up on (git's own limit is 40). */
const MAX_LINKS = 40;

/** The prefix git strips from a path value, which then skips a missing file (review H-01). */
const OPTIONAL = ':(optional)';

/**
 * The configured names in effect: every non-empty value. git keeps the values in a sorted set, so
 * an empty value from configuration sorts first and resets nothing (review H-02).
 */
async function configuredNames(root: string): Promise<string[]> {
  const values: string[] = [];
  await streamGit(['config', '-z', '--get-all', 'blame.ignoreRevsFile'], { cwd: root, separator: '\0', okExitCodes: [1] }, (v) =>
    values.push(v),
  );
  return values.map((v) => (v.startsWith(OPTIONAL) ? v.slice(OPTIONAL.length) : v)).filter((v) => v !== '');
}

interface TreeEntry {
  mode: string;
  object: string;
}

/**
 * Looks names up one tree object at a time, so no name ever reaches git as a pathspec (review
 * H-01, H-04). Each tree is listed once per run of `committedBlob`.
 */
function treeReader(root: string): (tree: string, name: string) => Promise<TreeEntry | undefined> {
  const listed = new Map<string, Promise<Map<string, TreeEntry>>>();
  const list = async (tree: string): Promise<Map<string, TreeEntry>> => {
    const entries = new Map<string, TreeEntry>();
    await streamGit(['ls-tree', '-z', tree], { cwd: root, separator: '\0' }, (record) => {
      const tab = record.indexOf('\t');
      if (tab < 0) return;
      const [mode = '', , object = ''] = record.slice(0, tab).split(' ');
      entries.set(record.slice(tab + 1), { mode, object });
    });
    return entries;
  };
  return async (tree, name) => {
    let entries = listed.get(tree);
    if (entries === undefined) {
      entries = list(tree);
      listed.set(tree, entries);
    }
    return (await entries).get(name);
  };
}

/**
 * The blob HEAD holds at `path`, resolving it one part at a time and following committed symlinks
 * at every part, inside HEAD's tree only (review G-02, H-04). An absolute target, a path that
 * leaves the tree, or more than MAX_LINKS links gives undefined.
 */
async function committedBlob(root: string, headSha: CommitSha, path: string): Promise<string | undefined> {
  const lookup = treeReader(root);
  const rootTree = `${headSha}^{tree}`;
  const folders: string[] = [];
  let pending = path.split('/');
  let links = 0;
  while (pending.length > 0) {
    const [part = '', ...rest] = pending;
    pending = rest;
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (folders.pop() === undefined) return undefined;
      continue;
    }
    const entry = await lookup(folders.at(-1) ?? rootTree, part);
    if (entry === undefined) return undefined;
    if (entry.mode === '040000') {
      folders.push(entry.object);
    } else if (entry.mode === '120000') {
      links += 1;
      if (links > MAX_LINKS) return undefined;
      const target = (await runGitBuffer(['cat-file', 'blob', entry.object], { cwd: root })).toString('utf8');
      if (posix.isAbsolute(target)) return undefined;
      pending = [...target.split('/'), ...pending];
    } else if (entry.mode === '100644' || entry.mode === '100755') {
      return pending.every((p) => p === '' || p === '.') ? entry.object : undefined;
    } else {
      return undefined;
    }
  }
  return undefined;
}

/**
 * The extra `git blame` arguments for this run: the clearing flag, then HEAD's committed copy of
 * each configured file, in order. `pinDir` is called only when a copy must be written.
 */
export async function ignoreRevsArgs(root: string, headSha: CommitSha, pinDir: () => string): Promise<string[]> {
  const args = [CLEAR];
  for (const configured of await configuredNames(root)) {
    const rel = isAbsolute(configured) ? relative(root, configured) : configured;
    if (rel === '' || isAbsolute(rel)) continue;
    const blob = await committedBlob(root, headSha, rel.split(sep).join('/'));
    if (blob === undefined) continue;
    const pinned = join(pinDir(), `ignore-revs-${args.length}`);
    writeFileSync(pinned, await runGitBuffer(['cat-file', 'blob', blob], { cwd: root }), { mode: 0o600 });
    args.push(`--ignore-revs-file=${pinned}`);
  }
  return args;
}
