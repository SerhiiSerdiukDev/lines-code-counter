import { describe, expect, it } from 'vitest';

import { buildIgnoreMatcher, isCounted, type TreeEntry } from '../../../src/analysis/countedEntries.js';
import { DEFAULT_NOISE_PATTERNS } from '../../../src/config/ignorePatterns.js';

const file = (path: string, mode = '100644'): TreeEntry => ({ mode, path });

describe('analysis/countedEntries — buildIgnoreMatcher', () => {
  it('excludes default noise files (AC-05)', () => {
    const matches = buildIgnoreMatcher(DEFAULT_NOISE_PATTERNS);
    for (const p of ['package-lock.json', 'dist/a.js', 'vendor/x.php', 'img/logo.png', 'app.min.js']) {
      expect(matches(p), p).toBe(true);
    }
    expect(matches('src/app.ts')).toBe(false);
  });

  it('excludes files matching a user pattern on top of the defaults (AC-06)', () => {
    const matches = buildIgnoreMatcher([...DEFAULT_NOISE_PATTERNS, '*.snap']);
    expect(matches('src/__snapshots__/a.test.ts.snap')).toBe(true);
    expect(matches('src/a.test.ts')).toBe(false);
  });

  it('is case-sensitive', () => {
    const matches = buildIgnoreMatcher(['Dist/']);
    expect(matches('dist/a.js')).toBe(false);
    expect(matches('Dist/a.js')).toBe(true);
  });

  it('honours anchored patterns', () => {
    const matches = buildIgnoreMatcher(['/top.txt']);
    expect(matches('top.txt')).toBe(true);
    expect(matches('sub/top.txt')).toBe(false);
  });
});

describe('analysis/countedEntries — isCounted', () => {
  const ctx = {
    matcher: buildIgnoreMatcher(['*.snap']),
    binary: new Set(['img/raw.dat']),
    lfsPointers: new Set(['assets/big.psd']),
  };

  it('counts regular and executable files', () => {
    expect(isCounted(file('src/a.ts'), ctx)).toBe(true);
    expect(isCounted(file('bin/run', '100755'), ctx)).toBe(true);
  });

  it('skips symlinks and submodules', () => {
    expect(isCounted(file('link', '120000'), ctx)).toBe(false);
    expect(isCounted(file('sub', '160000'), ctx)).toBe(false);
  });

  it('skips matched, binary and LFS-pointer files', () => {
    expect(isCounted(file('a.test.ts.snap'), ctx)).toBe(false);
    expect(isCounted(file('img/raw.dat'), ctx)).toBe(false);
    expect(isCounted(file('assets/big.psd'), ctx)).toBe(false);
  });
});
