/**
 * blame.ignoreRevsFile pinned to committed history (AC-21, AC-01; review F-10, G-02). Only the
 * analysed repository's own configuration can name the files (personal and system configuration
 * are off). Each named file's committed copy at HEAD is extracted to a run-owned temporary
 * folder; blame always drops the configured list first, so a missing or uncommitted
 * working-folder copy never counts.
 */
import { writeFileSync } from 'node:fs';
import { isAbsolute, join, posix, relative, resolve, sep } from 'node:path';

import type { CommitSha } from '../shared/types.js';
import { runGitBuffer, streamGit } from './run.js';

/**
 * Drops every ignore-revs file named by configuration. (`--ignore-revs-file=` with an empty name
 * does not: git keeps the list sorted, so the empty entry is processed before the configured one.)
 */
const CLEAR = '--no-ignore-revs-file';

/** How many symlinks are followed before a name is given up on (git's own limit is 40). */
const MAX_LINKS = 40;

/** The configured names in effect: every value after the last empty one (git resets the list there). */
async function configuredNames(root: string): Promise<string[]> {
  const values: string[] = [];
  await streamGit(['config', '-z', '--get-all', 'blame.ignoreRevsFile'], { cwd: root, separator: '\0', okExitCodes: [1] }, (v) =>
    values.push(v),
  );
  const reset = values.lastIndexOf('');
  return values.slice(reset + 1);
}

/** One entry of HEAD's tree: mode and object, or undefined when the path is not there. */
async function treeEntry(root: string, headSha: CommitSha, path: string): Promise<{ mode: string; object: string } | undefined> {
  const records: string[] = [];
  await streamGit(['ls-tree', '-z', '--full-tree', headSha, '--', path], { cwd: root, separator: '\0' }, (r) => records.push(r));
  for (const record of records) {
    const tab = record.indexOf('\t');
    if (tab < 0 || record.slice(tab + 1) !== path) continue;
    const [mode = '', , object = ''] = record.slice(0, tab).split(' ');
    return { mode, object };
  }
  return undefined;
}

/** A tree path inside the repository, or undefined when it leaves it. */
function insideTree(path: string): string | undefined {
  const normal = posix.normalize(path);
  if (normal === '.' || normal === '..' || normal.startsWith('../') || posix.isAbsolute(normal)) return undefined;
  return normal;
}

/** The blob HEAD holds at `path`, following committed symlinks inside HEAD's tree. */
async function committedBlob(root: string, headSha: CommitSha, path: string): Promise<string | undefined> {
  let current: string | undefined = path;
  for (let hops = 0; current !== undefined && hops <= MAX_LINKS; hops += 1) {
    const entry = await treeEntry(root, headSha, current);
    if (entry === undefined) return undefined;
    if (entry.mode === '100644' || entry.mode === '100755') return entry.object;
    if (entry.mode !== '120000') return undefined;
    const target = (await runGitBuffer(['cat-file', 'blob', entry.object], { cwd: root })).toString('utf8');
    current = posix.isAbsolute(target) ? undefined : insideTree(posix.join(posix.dirname(current), target));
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
    const rel = relative(root, resolve(root, configured));
    if (rel === '' || rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel)) continue;
    const blob = await committedBlob(root, headSha, rel.split(sep).join('/'));
    if (blob === undefined) continue;
    const pinned = join(pinDir(), `ignore-revs-${args.length}`);
    writeFileSync(pinned, await runGitBuffer(['cat-file', 'blob', blob], { cwd: root }), { mode: 0o600 });
    args.push(`--ignore-revs-file=${pinned}`);
  }
  return args;
}
