/**
 * Ports the pipeline drives (ADR-0005). `src/git` and `src/report` satisfy them structurally;
 * `src/cli/main.ts` binds the adapters. Unit tests use fakes.
 */
import type { IdentityRow } from '../analysis/identity.js';
import type { TimelineCommit } from '../analysis/samplePoints.js';
import type { CommitSha, RelPath } from '../shared/types.js';

export interface RepoInfo {
  readonly root: string;
  readonly gitDir: string;
  readonly commonDir: string;
  readonly headSha: CommitSha;
  readonly headDateUtc: string;
}

export interface TreeEntryWithBlob {
  readonly path: RelPath;
  readonly mode: string;
  readonly blobSha: string;
  /** The name is not valid UTF-8: never counted, reported as skipped (review F-12). */
  readonly invalidName?: true;
}

export interface GitPort {
  /** GIT_MISSING / GIT_TOO_OLD. */
  probeVersion(): Promise<void>;
  /** NOT_A_CLONE / PERMISSION_DENIED / INCOMPLETE_CLONE. */
  probeRepository(path: string): Promise<RepoInfo>;
  /** First-parent commits, newest first. */
  readTimeline(root: string, headSha: CommitSha): Promise<TimelineCommit[]>;
  /** Every commit reachable from HEAD, mailmap pinned to HEAD. */
  readIdentities(root: string, headSha: CommitSha): Promise<IdentityRow[]>;
  touchedPaths(root: string, fromSha: CommitSha, toSha: CommitSha): Promise<Set<RelPath>>;
  listTree(root: string, sha: CommitSha): Promise<TreeEntryWithBlob[]>;
  /** Paths git judges binary at `sha` on their own content, among `paths` (every path when undefined). */
  binaryPaths(root: string, sha: CommitSha, paths: readonly RelPath[] | undefined): Promise<Set<RelPath>>;
  lfsPointers(root: string, entries: readonly TreeEntryWithBlob[]): Promise<Set<RelPath>>;
  blameCounts(root: string, sha: CommitSha, path: RelPath): Promise<Map<CommitSha, number>>;
}

export interface OutputPort {
  isDirectory(path: string): Promise<boolean>;
  /** The real path, or undefined when it does not exist. */
  realpath(path: string): Promise<string | undefined>;
  /** undefined when the folder exists and is writable, else the reason. */
  probeWritable(dir: string): Promise<string | undefined>;
  /** Temp file beside the target, then rename. Reports whether a file was replaced. */
  writeAtomic(path: string, content: string): Promise<{ readonly replaced: boolean }>;
}

export type Phase = 'reading history' | 'resolving authors' | 'sampling' | 'rendering';

export interface Count {
  readonly done: number;
  readonly total: number;
  readonly unit: string;
}

export interface ProgressEvent {
  readonly phase: Phase;
  readonly counts: readonly Count[];
}

export type ProgressSink = (event: ProgressEvent) => void;

export interface Clock {
  /** Milliseconds, monotonic enough for progress cadence and timings. */
  now(): number;
}
