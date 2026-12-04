import { describe, expect, it } from 'vitest';

import { AppError, exitCodeFor, INTERNAL_EXIT_CODE } from '../../src/shared/errors.js';

describe('shared/errors (skeleton smoke)', () => {
  it('maps USAGE to a non-zero exit code distinct from internal errors', () => {
    expect(exitCodeFor('USAGE')).toBe(2);
    expect(exitCodeFor('USAGE')).not.toBe(INTERNAL_EXIT_CODE);
  });

  it('carries its code and message', () => {
    const err = new AppError('USAGE', 'bad flag');
    expect(err).toBeInstanceOf(Error);
    expect(err.code).toBe('USAGE');
    expect(err.message).toBe('bad flag');
  });
});
