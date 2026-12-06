/**
 * Touched paths between two sample points (ADR-0002): every path changed by a first-parent commit
 * in `from..to`, merges diffed against their first parent, renames split into delete + add.
 */
import type { CommitSha, RelPath } from '../shared/types.js';
import { streamGit } from './run.js';

export async function touchedPaths(root: string, fromSha: CommitSha, toSha: CommitSha): Promise<Set<RelPath>> {
  const touched = new Set<RelPath>();
  if (fromSha === toSha) return touched;
  await streamGit(
    [
      'log',
      '--first-parent',
      '--diff-merges=first-parent',
      '--name-only',
      '--no-renames',
      '--no-textconv',
      '--no-ext-diff',
      '--no-show-signature',
      '-z',
      '--format=',
      `${fromSha}..${toSha}`,
      '--',
    ],
    // A name that is not valid UTF-8 is never counted (review F-12), so it is never needed here.
    { cwd: root, separator: '\0', onInvalidUtf8: () => undefined },
    // A record is the path exactly as git wrote it: a leading newline is part of the name.
    (record) => {
      if (record !== '') touched.add(record);
    },
  );
  return touched;
}
