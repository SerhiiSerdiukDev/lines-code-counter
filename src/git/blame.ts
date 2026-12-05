/**
 * Plain last-changer attribution for one file at one commit (spec §1): `git blame --porcelain`
 * streamed and reduced to commit → surviving lines. No -w, -M or -C; no textconv.
 */
import type { CommitSha, RelPath } from '../shared/types.js';
import { streamGit } from './run.js';

const GROUP_HEADER = /^([0-9a-f]{40,64}) \d+ \d+ (\d+)$/;

/** `extraArgs`: the run's pinned ignore-revs arguments (see ignoreRevs.ts). */
export async function blameCounts(
  root: string,
  sha: CommitSha,
  path: RelPath,
  extraArgs: readonly string[] = [],
): Promise<Map<CommitSha, number>> {
  const counts = new Map<CommitSha, number>();
  await streamGit(['blame', '--porcelain', '--no-textconv', ...extraArgs, sha, '--', path], { cwd: root }, (line) => {
    if (line.startsWith('\t')) return;
    const m = GROUP_HEADER.exec(line);
    if (m?.[1] !== undefined) counts.set(m[1], (counts.get(m[1]) ?? 0) + Number(m[2]));
  });
  return counts;
}
