/**
 * One sample point per UTC month along the first-parent timeline (spec §1 sample point rule;
 * AC-08, AC-10). Pure: no clock is read, months are computed in UTC.
 */
import type { CommitSha } from '../shared/types.js';

/** A first-parent commit with its committer date (ISO-8601). */
export interface TimelineCommit {
  readonly sha: CommitSha;
  readonly committerDateUtc: string;
}

export interface SamplePoint {
  /** `YYYY-MM`, UTC. */
  readonly month: string;
  readonly sha: CommitSha;
}

/** The UTC calendar month `YYYY-MM` of an ISO-8601 instant. */
export function utcMonthOf(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) throw new Error(`invalid commit date: ${isoDate}`);
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function previousMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 1 ? `${String(year - 1).padStart(4, '0')}-12` : `${month.slice(0, 4)}-${String(m - 1).padStart(2, '0')}`;
}

/**
 * `timeline` is newest → oldest (HEAD first). Returns one point per month, oldest → newest, from
 * the earliest commit month to HEAD's month. A month's point is the first commit met walking back
 * from HEAD whose committer date is on or before that month's end; HEAD is the last point.
 */
export function selectSamplePoints(timeline: readonly TimelineCommit[]): SamplePoint[] {
  const head = timeline[0];
  if (head === undefined) throw new Error('selectSamplePoints needs at least one commit');
  const months = timeline.map((c) => utcMonthOf(c.committerDateUtc));
  const lastMonth = months[0] ?? '';
  const firstMonth = months.reduce((min, m) => (m < min ? m : min), lastMonth);

  // Walking months backwards, the first qualifying index only ever moves towards the root.
  const points: SamplePoint[] = [];
  let i = 0;
  for (let month = lastMonth; month >= firstMonth; month = previousMonth(month)) {
    while (i < timeline.length && (months[i] ?? '') > month) i += 1;
    const commit = timeline[i];
    if (commit === undefined) break;
    points.push({ month, sha: commit.sha });
  }
  return points.reverse();
}
