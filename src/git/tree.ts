/** Tree entries at a commit (`git ls-tree`; never a checkout). */
import type { CommitSha, RelPath } from '../shared/types.js';
import { streamGit } from './run.js';

export interface GitTreeEntry {
  readonly path: RelPath;
  readonly mode: string;
  readonly blobSha: string;
  /**
   * The name is not valid UTF-8 (review F-12): `path` is only a Latin-1 rendering that git would not
   * resolve, so the entry is never counted, only reported as skipped.
   */
  readonly invalidName?: true;
}

function parse(record: string): { path: RelPath; mode: string; blobSha: string } {
  const tab = record.indexOf('\t');
  const [mode = '', , blobSha = ''] = record.slice(0, tab).split(' ');
  return { path: record.slice(tab + 1), mode, blobSha };
}

export async function listTree(root: string, sha: CommitSha): Promise<GitTreeEntry[]> {
  const entries: GitTreeEntry[] = [];
  await streamGit(
    ['ls-tree', '-r', '-z', '--full-tree', sha],
    {
      cwd: root,
      separator: '\0',
      onInvalidUtf8: (raw) => {
        // Decoded as Latin-1, so distinct byte names stay distinct when they are counted (review H-05).
        if (raw.length > 0) entries.push({ ...parse(raw.toString('latin1')), invalidName: true });
      },
    },
    (record) => {
      if (record !== '') entries.push(parse(record));
    },
  );
  return entries;
}
