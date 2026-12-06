import { describe, expect, it } from 'vitest';

import { fileTypeOf, NO_EXTENSION } from '../../../src/analysis/fileType.js';

describe('analysis/fileType — fileTypeOf (AC-03b)', () => {
  it('uses the literal "(no extension)" label', () => {
    expect(NO_EXTENSION).toBe('(no extension)');
  });

  it.each([
    ['src/index.ts', '.ts'],
    ['x.d.ts', '.ts'],
    ['types/x.d.ts', '.ts'],
    ['.eslintrc', NO_EXTENSION],
    ['config/.eslintrc', NO_EXTENSION],
    ['Makefile', NO_EXTENSION],
    ['scripts/build', NO_EXTENSION],
    ['A.TS', '.ts'],
    ['b.ts', '.ts'],
    ['Component.TSX', '.tsx'],
    ['dir.v2/README', NO_EXTENSION],
    ['file.', NO_EXTENSION],
    ['.env.local', '.local'],
    ['archive.tar.gz', '.gz'],
  ])('%s → %s', (path, type) => {
    expect(fileTypeOf(path)).toBe(type);
  });
});
