// git — typed adapter over the system `git` CLI. Argument arrays only, never a shell string.
// Read-only to the analysed repo: no checkout, no worktree writes. Satisfies pipeline's GitPort
// once bound in src/cli/main.ts.
export { binaryPaths, createShadowGitDir, emptyTreeSha, type ShadowGitDir } from './binary.js';
export { blameCounts } from './blame.js';
export { readTimeline } from './history.js';
export type { TimelineCommit } from './history.js';
export { readIdentities } from './identities.js';
export { ignoreRevsArgs } from './ignoreRevs.js';
export type { IdentityRow } from './identities.js';
export { lfsPointers } from './lfs.js';
export { createPool } from './pool.js';
export type { PoolRun } from './pool.js';
export { probeRepository, toUtcIso } from './repo.js';
export type { RepositoryInfo } from './repo.js';
export { GitFailedError, isolatedEnv, runGit, runGitBuffer, streamGit } from './run.js';
export type { GitOptions } from './run.js';
export { createEmptyWorkTree, removeEmptyWorkTree } from './tempDir.js';
export { touchedPaths } from './touched.js';
export { listTree } from './tree.js';
export type { GitTreeEntry } from './tree.js';
export { isAtLeast, MIN_GIT_VERSION, parseGitVersion, probeGitVersion } from './version.js';
export type { GitVersion } from './version.js';
