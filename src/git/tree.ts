/** Tree entries at a commit (`git ls-tree`; never a checkout). */
import type { CommitSha, RelPath } from '../shared/types.js';
import { streamGit } from './run.js';

export interface GitTreeEntry {
  readonly path: RelPath;
  readonly mode: string;
  readonly blobSha: string;
  /**
   * The name is not valid UTF-8 (review F-12): `path` is only a lossy rendering that git would not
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
        if (raw.length > 0) entries.push({ ...parse(raw.toString('utf8')), invalidName: true });
      },
    },
    (record) => {
      if (record !== '') entries.push(parse(record));
    },
  );
  return entries;
}
