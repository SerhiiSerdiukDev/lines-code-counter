/** Repository probes for the preflight (contracts/cli.md §7 rows 7–8; AC-17, AC-17b, AC-18, AC-19). */
import { readdir, stat } from 'node:fs/promises';

import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';
import type { CommitSha } from '../shared/types.js';
import { runGit } from './run.js';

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

export async function probeRepository(path: string): Promise<RepositoryInfo> {
  const notAClone = (reason: string): AppError =>
    new AppError('NOT_A_CLONE', `${quoteForTerminal(path)} is not an analysable clone: ${reason}`);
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
  } catch (err) {
    throw cannotRead(err);
  }

  const git = (args: string[], okExitCodes: number[] = []) => runGit(args, { cwd: path, okExitCodes });
  const lines = (out: string) => out.split('\n').filter((l) => l !== '');

  let bare: string;
  try {
    bare = (await git(['rev-parse', '--is-bare-repository'])).trim();
  } catch (err) {
    if (err instanceof AppError && err.code === 'GIT_FAILED') throw notAClone('it is not inside a git repository');
    throw err;
  }
  if (bare === 'true') throw notAClone('it is a bare repository with no checked-out files');

  let located: string[];
  try {
    located = lines(
      await git(['rev-parse', '--path-format=absolute', '--show-toplevel', '--absolute-git-dir', '--git-common-dir', '--is-shallow-repository']),
    );
  } catch (err) {
    if (err instanceof AppError && err.code === 'GIT_FAILED') throw notAClone('it is not inside a git repository');
    throw err;
  }
  const [root = '', gitDir = '', commonDir = '', shallow = ''] = located;

  const headSha = (await git(['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'], [1])).trim();
  if (headSha === '') throw notAClone('the repository has no commits');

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
