import ignore from 'ignore';
import { describe, expect, it } from 'vitest';

import { DEFAULT_NOISE_PATTERNS, mergePatterns, validatePattern } from '../../../src/config/ignorePatterns.js';
import { AppError } from '../../../src/shared/errors.js';

const CONFIG_PATH = '/home/test-user/lcc.json';

function rejection(fn: () => unknown): AppError {
  try {
    fn();
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected a rejection');
}

describe('config/ignorePatterns — DEFAULT_NOISE_PATTERNS (AC-05)', () => {
  const matcher = ignore({ ignorecase: false }).add([...DEFAULT_NOISE_PATTERNS]);

  it.each([
    ['lock files', ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'sub/Gemfile.lock', 'npm-shrinkwrap.json']],
    ['generated code', ['web/app.min.js', 'web/app.min.css', 'web/app.js.map', 'api/types.generated.ts', 'src/__generated__/schema.ts']],
    ['build output', ['dist/index.js', 'packages/a/build/out.js', 'coverage/lcov.info', 'out/main.js', '.next/cache.json']],
    ['vendored code', ['vendor/lib.php', 'node_modules/x/index.js', 'third_party/a.c', 'bower_components/b.js']],
    ['binaries', ['bin/tool.exe', 'lib/x.so', 'lib/x.dll', 'pkg/a.jar', 'a.zip', 'docs/manual.pdf', 'fonts/f.woff2']],
    ['images', ['img/a.png', 'img/b.jpg', 'img/c.jpeg', 'img/d.gif', 'favicon.ico', 'icons/e.svg', 'img/f.webp']],
  ])('excludes %s', (_category, paths) => {
    for (const path of paths) expect(matcher.ignores(path), path).toBe(true);
  });

  it('keeps ordinary source files', () => {
    for (const path of ['src/index.ts', 'README.md', 'src/build.ts', 'lib/vendor.ts', 'Makefile', '.eslintrc']) {
      expect(matcher.ignores(path), path).toBe(false);
    }
  });

  it('every default pattern is itself valid', () => {
    for (const p of DEFAULT_NOISE_PATTERNS) expect(() => validatePattern(p, 'the command line')).not.toThrow();
  });
});

describe('config/ignorePatterns — validatePattern (cli.md §4.3, AC-07)', () => {
  it.each([
    ['', 'it is empty'],
    ['   ', 'it is empty'],
    ['!vendor/', 're-including files with a leading ! is not supported'],
    ['a\u0000b', 'it contains a NUL character or a line break'],
    ['a\nb', 'it contains a NUL character or a line break'],
    ['a\rb', 'it contains a NUL character or a line break'],
    ['foo\\', 'it ends with an unescaped backslash'],
    ['foo\\\\\\', 'it ends with an unescaped backslash'],
  ])('rejects %j: %s', (pattern, rule) => {
    const err = rejection(() => validatePattern(pattern, 'the command line'));
    expect(err.code).toBe('IGNORE_PATTERN_INVALID');
    expect(err.message).toBe(
      `ignore pattern ${JSON.stringify(pattern)} from the command line is not accepted: ${rule}`,
    );
  });

  it('accepts an escaped trailing backslash and ordinary patterns', () => {
    for (const p of ['foo\\\\', '*.snap', 'fixtures/', '\\!important.txt', '/root-only.txt']) {
      expect(() => validatePattern(p, 'the command line'), p).not.toThrow();
    }
  });

  it('names the configuration file and index as the source', () => {
    const err = rejection(() => validatePattern('!x', `"${CONFIG_PATH}" ignore[2]`));
    expect(err.message).toBe(
      `ignore pattern "!x" from "${CONFIG_PATH}" ignore[2] is not accepted: re-including files with a leading ! is not supported`,
    );
  });
});

describe('config/ignorePatterns — mergePatterns (AC-06)', () => {
  it('lists defaults, then config, then CLI patterns, each with its source', () => {
    const merged = mergePatterns({
      config: { path: CONFIG_PATH, patterns: ['*.snap', 'fixtures/'] },
      cli: ['*.snap', 'e2e/'],
    });
    const defaults = DEFAULT_NOISE_PATTERNS.map((pattern) => ({ pattern, source: 'default' }));
    expect(merged).toEqual([
      ...defaults,
      { pattern: '*.snap', source: 'config' },
      { pattern: 'fixtures/', source: 'config' },
      { pattern: '*.snap', source: 'cli' },
      { pattern: 'e2e/', source: 'cli' },
    ]);
  });

  it('works with no configuration file', () => {
    const merged = mergePatterns({ cli: ['*.snap'] });
    expect(merged.at(-1)).toEqual({ pattern: '*.snap', source: 'cli' });
    expect(merged).toHaveLength(DEFAULT_NOISE_PATTERNS.length + 1);
  });

  it('reports a bad configuration pattern before a bad command-line one', () => {
    const err = rejection(() =>
      mergePatterns({ config: { path: CONFIG_PATH, patterns: ['ok', '!bad-config'] }, cli: ['!bad-cli'] }),
    );
    expect(err.message).toBe(
      `ignore pattern "!bad-config" from "${CONFIG_PATH}" ignore[1] is not accepted: re-including files with a leading ! is not supported`,
    );
  });

  it('names the command line as the source of a bad flag', () => {
    const err = rejection(() => mergePatterns({ cli: ['  '] }));
    expect(err.message).toBe('ignore pattern "  " from the command line is not accepted: it is empty');
  });
});
