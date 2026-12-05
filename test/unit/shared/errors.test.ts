import { describe, expect, it } from 'vitest';

import { AppError, exitCodeFor, INTERNAL_EXIT_CODE, type ErrorCode } from '../../../src/shared/errors.js';
import { quoteForTerminal } from '../../../src/shared/quote.js';

// contracts/cli.md §6 — the exit number per ErrorCode. Never renumbered.
const CONTRACT: ReadonlyArray<readonly [ErrorCode, number]> = [
  ['TOTALS_MISMATCH', 1],
  ['USAGE', 2],
  ['CONFIG_INVALID', 3],
  ['IGNORE_PATTERN_INVALID', 4],
  ['ALIAS_CONFLICT', 5],
  ['GIT_MISSING', 6],
  ['GIT_TOO_OLD', 7],
  ['NOT_A_CLONE', 8],
  ['INCOMPLETE_CLONE', 9],
  ['OUTPUT_INSIDE_REPO', 10],
  ['PERMISSION_DENIED', 11],
  ['GIT_FAILED', 12],
];

describe('shared/errors — exit codes (cli.md §6)', () => {
  it.each(CONTRACT)('%s exits with %i', (code, exit) => {
    expect(exitCodeFor(code)).toBe(exit);
  });

  it('TOTALS_MISMATCH shares exit 1 with internal errors but is an AppError', () => {
    expect(exitCodeFor('TOTALS_MISMATCH')).toBe(INTERNAL_EXIT_CODE);
    const err = new AppError('TOTALS_MISMATCH', 'internal error: totals differ');
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe('TOTALS_MISMATCH');
  });

  it('every non-internal code has its own exit number', () => {
    const numbers = CONTRACT.filter(([c]) => c !== 'TOTALS_MISMATCH').map(([c]) => exitCodeFor(c));
    expect(new Set(numbers).size).toBe(numbers.length);
  });
});

describe('shared/quote — quoteForTerminal', () => {
  it('wraps a plain value in double quotes', () => {
    expect(quoteForTerminal('/home/test-user/code')).toBe('"/home/test-user/code"');
  });

  it('escapes an ANSI escape sequence so the terminal is not affected', () => {
    const quoted = quoteForTerminal('\u001b[31mred');
    expect(quoted).toBe('"\\u001b[31mred"');
    expect(quoted).not.toContain('\u001b');
  });

  it('escapes newlines, carriage returns, tabs, quotes and backslashes', () => {
    expect(quoteForTerminal('a\nb\rc\td"e\\f')).toBe('"a\\nb\\rc\\td\\"e\\\\f"');
  });

  it('escapes DEL and C1 control characters that JSON leaves raw', () => {
    const quoted = quoteForTerminal('x\u007fy\u009bz');
    expect(quoted).toBe('"x\\u007fy\\u009bz"');
  });

  it('keeps printable unicode as written', () => {
    expect(quoteForTerminal('Тест Юзер')).toBe('"Тест Юзер"');
  });
});
