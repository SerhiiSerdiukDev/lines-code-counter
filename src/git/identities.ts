/**
 * The identity pass (ADR-0003): one streamed `git log` over every commit reachable from HEAD with
 * raw and mailmap-applied identities. The mailmap is pinned to HEAD's committed `.mailmap`: the
 * work tree is an empty folder and `mailmap.blob` names HEAD's blob, so an uncommitted `.mailmap`
 * never counts (AC-21).
 */
import type { CommitSha } from '../shared/types.js';
import { toUtcIso } from './repo.js';
import { runGit, streamGit } from './run.js';

export interface IdentityRow {
  readonly sha: CommitSha;
  readonly rawEmail: string;
  readonly rawName: string;
  readonly mappedEmail: string;
  readonly mappedName: string;
  readonly committerDateUtc: string;
}

export async function readIdentities(root: string, headSha: CommitSha, emptyWorkTree: string): Promise<IdentityRow[]> {
  const blob = (
    await runGit(['rev-parse', '--verify', '--quiet', `${headSha}:.mailmap`], { cwd: root, okExitCodes: [1] })
  ).trim();
  const mailmap = blob === '' ? [] : ['-c', `mailmap.blob=${blob}`];
  // Run from inside the empty work tree: git reads `.mailmap` relative to its cwd, and
  // GIT_WORK_TREE only takes effect together with GIT_DIR.
  const gitDir = (await runGit(['rev-parse', '--absolute-git-dir'], { cwd: root })).trim();
  const rows: IdentityRow[] = [];
  await streamGit(
    [...mailmap, 'log', '--no-show-signature', '--format=%H%x00%ae%x00%an%x00%aE%x00%aN%x00%cI', headSha, '--'],
    { cwd: emptyWorkTree, env: { GIT_DIR: gitDir, GIT_WORK_TREE: emptyWorkTree } },
    (line) => {
      if (line === '') return;
      const [sha = '', rawEmail = '', rawName = '', mappedEmail = '', mappedName = '', date = ''] = line.split('\0');
      rows.push({ sha, rawEmail, rawName, mappedEmail, mappedName, committerDateUtc: toUtcIso(date) });
    },
  );
  return rows;
}
