/**
 * blame.ignoreRevsFile pinned to committed history (AC-21, AC-01; review F-10). Only the analysed
 * repository's own configuration can name the file (personal and system configuration are off).
 * Its committed copy at HEAD is extracted to a run-owned temporary folder; blame always drops the
 * configured list first, so a missing or uncommitted working-folder copy never counts.
 */
import { writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import type { CommitSha } from '../shared/types.js';
import { runGit, runGitBuffer } from './run.js';

/**
 * Drops every ignore-revs file named by configuration. (`--ignore-revs-file=` with an empty name
 * does not: git keeps the list sorted, so the empty entry is processed before the configured one.)
 */
const CLEAR = '--no-ignore-revs-file';

/**
 * The extra `git blame` arguments for this run: the clearing flag, then HEAD's committed copy of
 * the configured file when there is one. `pinDir` is called only when a copy must be written.
 */
export async function ignoreRevsArgs(root: string, headSha: CommitSha, pinDir: () => string): Promise<string[]> {
  const configured = (await runGit(['config', '--get', 'blame.ignoreRevsFile'], { cwd: root, okExitCodes: [1] })).trim();
  if (configured === '') return [CLEAR];
  const rel = relative(root, resolve(root, configured));
  if (rel === '' || rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel)) return [CLEAR];
  const spec = `${headSha}:${rel.split(sep).join('/')}`;
  // `<rev>:<path>` takes everything after the colon as the path, so the type is checked apart.
  const object = (await runGit(['rev-parse', '--verify', '--quiet', spec], { cwd: root, okExitCodes: [1] })).trim();
  if (object === '') return [CLEAR];
  const type = (await runGit(['cat-file', '-t', object], { cwd: root })).trim();
  if (type !== 'blob') return [CLEAR];
  const blob = object;
  const pinned = join(pinDir(), 'ignore-revs');
  writeFileSync(pinned, await runGitBuffer(['cat-file', 'blob', blob], { cwd: root }), { mode: 0o600 });
  return [CLEAR, `--ignore-revs-file=${pinned}`];
}
