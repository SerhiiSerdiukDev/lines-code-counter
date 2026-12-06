/** Repository probes for the preflight (contracts/cli.md §7 rows 7–8; AC-17, AC-17b, AC-18, AC-19). */
import { constants } from 'node:fs';
import { access, readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';
import type { CommitSha } from '../shared/types.js';
import { GitFailedError, runGit } from './run.js';

export interface RepositoryInfo {
  /** The working tree's top level (a linked working copy's own top level). */
  readonly root: string;
  /** This working tree's git directory. */
  readonly gitDir: string;
  /** The repository's common git directory (the main `.git` for a linked working copy). */
  readonly commonDir: string;
  readonly headSha: CommitSha;
  /** HEAD's committer date, ISO-8601 UTC (`…Z`). */
  readonly headDateUtc: string;
}

/** An ISO-8601 date with offset → the same instant as `YYYY-MM-DDTHH:MM:SSZ`. */
export function toUtcIso(isoDate: string): string {
  return new Date(isoDate).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function osReason(err: unknown): string {
  const code = (err as NodeJS.ErrnoException).code;
  if (code === 'EACCES' || code === 'EPERM') return 'permission denied';
  return code ?? (err instanceof Error ? err.message : String(err));
}

const notAnalysable = (path: string, reason: string): AppError =>
  new AppError('NOT_A_CLONE', `${quoteForTerminal(path)} is not an analysable clone: ${reason}`);

/** How a failed probe is reported, from git's first stderr line (AC-17, AC-19, review F-11). */
export function probeFailure(path: string, detail: string): AppError {
  if (/dubious ownership/i.test(detail)) {
    return notAnalysable(
      path,
      'git refuses it because it belongs to another user (dubious ownership). lcc ignores personal git settings, so a safe.directory entry there does not apply; run lcc as the owner of the repository.',
    );
  }
  if (/permission denied/i.test(detail)) {
    return new AppError('PERMISSION_DENIED', `cannot read ${quoteForTerminal(path)}: permission denied`);
  }
  if (/not a git repository/i.test(detail)) return notAnalysable(path, 'it is not inside a git repository');
  return notAnalysable(path, `git could not read it: ${detail}`);
}

/** Whether an error means this user lacks permission, not that the path is missing or of the wrong kind. */
const isPermissionError = (err: NodeJS.ErrnoException): boolean => err.code === 'EACCES' || err.code === 'EPERM';

/**
 * `path` if this user is refused access to it with `mode`. A missing path, or one that is not a
 * folder where one is expected (or is one where a file is expected), is not reported here: git
 * then says "not a git repository" and that is the reason given (review H-08).
 */
async function lockedPath(path: string, mode: number, folder: boolean): Promise<string | undefined> {
  const kind = await stat(path).then(
    (s) => (s.isDirectory() === folder ? 'expected' : 'other'),
    (err: NodeJS.ErrnoException) => (isPermissionError(err) ? 'locked' : 'other'),
  );
  if (kind === 'locked') return path;
  if (kind === 'other') return undefined;
  return access(path, mode).then(
    () => undefined,
    (err: NodeJS.ErrnoException) => (isPermissionError(err) ? path : undefined),
  );
}

/** A git file's `gitdir:` target, or a `commondir` file's target, resolved against `base`. */
async function pointer(file: string, prefix: string, base: string): Promise<string | undefined> {
  const text = await readFile(file, 'utf8').catch(() => undefined);
  const line = text?.split('\n')[0]?.trim();
  if (line === undefined || line === '' || !line.startsWith(prefix)) return undefined;
  return resolve(base, line.slice(prefix.length).trim());
}

/**
 * The first part of the repository git would use for `path` that this user cannot read: the
 * nearest `.git` at or above it, then (in its git dir) `HEAD`, and (in the common dir) `objects/`
 * and `refs/`. git itself only says "not a git repository" for these (review F-11, G-07).
 */
async function unreadableGitDir(path: string): Promise<string | undefined> {
  const dirMode = constants.R_OK | constants.X_OK;
  for (let dir = path; ; dir = dirname(dir)) {
    const entry = join(dir, '.git');
    const kind = await stat(entry).then(
      (s) => (s.isDirectory() ? 'dir' : 'file'),
      (err: NodeJS.ErrnoException) => (err.code === 'EACCES' ? 'locked' : undefined),
    );
    if (kind === 'locked') return entry;
    if (kind !== undefined) {
      const locked = await lockedPath(entry, kind === 'dir' ? dirMode : constants.R_OK, kind === 'dir');
      if (locked !== undefined) return locked;
      const gitDir = kind === 'dir' ? entry : await pointer(entry, 'gitdir:', dir);
      if (gitDir === undefined) return undefined;
      const commonDir = (await pointer(join(gitDir, 'commondir'), '', gitDir)) ?? gitDir;
      const parts: [string, number, boolean][] = [
        [gitDir, dirMode, true],
        [join(gitDir, 'HEAD'), constants.R_OK, false],
        [commonDir, dirMode, true],
        [join(commonDir, 'objects'), dirMode, true],
        [join(commonDir, 'refs'), dirMode, true],
      ];
      for (const [part, mode, folder] of parts) {
        const lockedPart = await lockedPath(part, mode, folder);
        if (lockedPart !== undefined) return lockedPart;
      }
      return undefined;
    }
    if (dirname(dir) === dir) return undefined;
  }
}

export async function probeRepository(path: string): Promise<RepositoryInfo> {
  const notAClone = (reason: string): AppError => notAnalysable(path, reason);
  const failed = async (err: unknown): Promise<never> => {
    if (!(err instanceof GitFailedError)) throw err;
    const locked = await unreadableGitDir(path);
    if (locked !== undefined) throw new AppError('PERMISSION_DENIED', `cannot read ${quoteForTerminal(locked)}: permission denied`);
    throw probeFailure(path, err.detail);
  };
  const cannotRead = (err: unknown): AppError =>
    new AppError('PERMISSION_DENIED', `cannot read ${quoteForTerminal(path)}: ${osReason(err)}`);

  let isDir: boolean;
  try {
    isDir = (await stat(path)).isDirectory();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw notAClone('the folder does not exist');
    throw cannotRead(err);
  }
  if (!isDir) throw notAClone('it is not inside a git repository');
  try {
    await readdir(path);
    // A folder that can be listed but not entered cannot be git's working folder (review G-04).
    await access(path, constants.R_OK | constants.X_OK);
  } catch (err) {
    throw cannotRead(err);
  }

  const git = (args: string[], okExitCodes: number[] = []) => runGit(args, { cwd: path, okExitCodes });
  const lines = (out: string) => out.split('\n').filter((l) => l !== '');

  const bare = (await git(['rev-parse', '--is-bare-repository']).catch(failed)).trim();
  if (bare === 'true') throw notAClone('it is a bare repository with no checked-out files');

  const located = lines(
    await git(['rev-parse', '--path-format=absolute', '--show-toplevel', '--absolute-git-dir', '--git-common-dir', '--is-shallow-repository']).catch(
      failed,
    ),
  );
  const [root = '', gitDir = '', commonDir = '', shallow = ''] = located;

  const headSha = (await git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'], [1])).trim();
  if (headSha === '') {
    // "No commits" only for an unborn HEAD; a HEAD naming a missing or broken object is git
    // failing to read the repository (review H-06).
    const named = (await git(['rev-parse', '--verify', '--quiet', 'HEAD'], [1])).trim();
    if (named === '') throw notAClone('the repository has no commits');
    const type = (await git(['cat-file', '-t', named]).catch(failed)).trim();
    throw notAClone(`git could not read it: HEAD names a ${type}, not a commit`);
  }

  const incomplete = (kind: string, how: string): AppError =>
    new AppError(
      'INCOMPLETE_CLONE',
      `${quoteForTerminal(root)} is a ${kind} clone; lcc needs the complete history and file contents locally. ${how}`,
    );
  if (shallow === 'true') throw incomplete('shallow', 'Complete it with "git fetch --unshallow", then run lcc again.');
  const promisor = lines(
    await git(['config', '--get-regexp', '^(extensions\\.partialclone|remote\\..*\\.promisor)$'], [1]),
  ).some((l) => !/\sfalse$/i.test(l));
  if (promisor) throw incomplete('partial', 'Clone the repository again without --filter, then run lcc again.');

  const headDate = (await git(['log', '-1', '--format=%cI', headSha])).trim();
  return { root, gitDir, commonDir, headSha, headDateUtc: toUtcIso(headDate) };
}
