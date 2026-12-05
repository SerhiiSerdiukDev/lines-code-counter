/** Tree entries at a commit (`git ls-tree`; never a checkout). */
import type { CommitSha, RelPath } from '../shared/types.js';
import { streamGit } from './run.js';

export interface GitTreeEntry {
  readonly path: RelPath;
  readonly mode: string;
  readonly blobSha: string;
}

export async function listTree(root: string, sha: CommitSha): Promise<GitTreeEntry[]> {
  const entries: GitTreeEntry[] = [];
  await streamGit(['ls-tree', '-r', '-z', '--full-tree', sha], { cwd: root, separator: '\0' }, (record) => {
    if (record === '') return;
    const tab = record.indexOf('\t');
    const [mode = '', , blobSha = ''] = record.slice(0, tab).split(' ');
    entries.push({ path: record.slice(tab + 1), mode, blobSha });
  });
  return entries;
}
