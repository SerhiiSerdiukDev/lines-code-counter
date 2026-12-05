/**
 * The supported git minimum. It is the newest flag the adapter relies on, per git's release notes:
 * `--diff-merges` 2.31.0, `--attr-source` 2.41.0, `--no-lazy-fetch` 2.45.0.
 */
import { AppError } from '../shared/errors.js';
import { runGit } from './run.js';

export type GitVersion = readonly [number, number, number];

export const MIN_GIT_VERSION: GitVersion = [2, 45, 0];

export function parseGitVersion(output: string): GitVersion | undefined {
  const m = /git version (\d+)\.(\d+)(?:\.(\d+))?/.exec(output);
  if (m === null) return undefined;
  return [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
}

export function isAtLeast(found: GitVersion, minimum: GitVersion): boolean {
  for (let i = 0; i < 3; i += 1) {
    if (found[i] !== minimum[i]) return (found[i] ?? 0) > (minimum[i] ?? 0);
  }
  return true;
}

const format = (v: GitVersion): string => v.join('.');

/** Preflight check 6. `run` is injectable for tests; GIT_MISSING propagates from the runner. */
export async function probeGitVersion(
  run: () => Promise<string> = () => runGit(['--version'], { cwd: process.cwd(), plain: true }),
): Promise<void> {
  const output = await run();
  const found = parseGitVersion(output);
  if (found === undefined || !isAtLeast(found, MIN_GIT_VERSION)) {
    const shown = found === undefined ? output.trim() || 'of unknown version' : format(found);
    throw new AppError('GIT_TOO_OLD', `git ${shown} is too old; lcc needs git ${format(MIN_GIT_VERSION)} or newer`);
  }
}
