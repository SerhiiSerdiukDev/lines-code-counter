import { describe, expect, it } from 'vitest';

import { probeFailure } from '../../../src/git/repo.js';

/** How a failed repository probe is reported (AC-17, AC-19, review F-11). */
describe('git/repo — probeFailure', () => {
  const path = '/work/repo';

  it('reports git refusing a repository owned by someone else, and why safe.directory does not help', () => {
    const err = probeFailure(path, "fatal: detected dubious ownership in repository at '/work/repo'");
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message).toBe(
      '"/work/repo" is not an analysable clone: git refuses it because it belongs to another user (dubious ownership). lcc ignores personal git settings, so a safe.directory entry there does not apply; run lcc as the owner of the repository.',
    );
  });

  it('reports permission denied from git as PERMISSION_DENIED', () => {
    const err = probeFailure(path, "fatal: cannot open '/work/repo/.git/HEAD': Permission denied");
    expect(err.code).toBe('PERMISSION_DENIED');
    expect(err.message).toBe('cannot read "/work/repo": permission denied');
  });

  it('keeps the plain message for "not a git repository"', () => {
    expect(probeFailure(path, 'fatal: not a git repository (or any of the parent directories): .git').message).toBe(
      '"/work/repo" is not an analysable clone: it is not inside a git repository',
    );
  });

  it("includes git's own line for any other failure", () => {
    const err = probeFailure(path, 'fatal: unknown repository format version 9');
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message).toBe('"/work/repo" is not an analysable clone: git could not read it: fatal: unknown repository format version 9');
  });
});
