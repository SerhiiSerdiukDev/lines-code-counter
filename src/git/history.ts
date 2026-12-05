/** The first-parent timeline from the checked-out commit (AC-08). */
import type { CommitSha } from '../shared/types.js';
import { toUtcIso } from './repo.js';
import { streamGit } from './run.js';

export interface TimelineCommit {
  readonly sha: CommitSha;
  /** ISO-8601 UTC committer date. */
  readonly committerDateUtc: string;
}

/** Newest first, as git walks it. */
export async function readTimeline(root: string, headSha: CommitSha): Promise<TimelineCommit[]> {
  const timeline: TimelineCommit[] = [];
  await streamGit(['log', '--first-parent', '--no-show-signature', '--format=%H%x00%cI', headSha, '--'], { cwd: root }, (line) => {
    if (line === '') return;
    const [sha = '', date = ''] = line.split('\0');
    timeline.push({ sha, committerDateUtc: toUtcIso(date) });
  });
  return timeline;
}
