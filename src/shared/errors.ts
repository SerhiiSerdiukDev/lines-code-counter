/**
 * The one error type the tool throws on purpose. `src/cli/main.ts` catches it,
 * prints `message` as a single stderr line and exits with `exitCodeFor(code)`.
 * Anything else that escapes is an internal error (exit 1, stack only with --verbose).
 *
 * Exit numbers are part of the CLI contract (contracts/cli.md §6). A new code takes
 * the next free number; existing numbers are never renumbered.
 */
export type ErrorCode =
  | 'TOTALS_MISMATCH'
  | 'USAGE'
  | 'CONFIG_INVALID'
  | 'IGNORE_PATTERN_INVALID'
  | 'ALIAS_CONFLICT'
  | 'GIT_MISSING'
  | 'GIT_TOO_OLD'
  | 'NOT_A_CLONE'
  | 'INCOMPLETE_CLONE'
  | 'OUTPUT_INSIDE_REPO'
  | 'PERMISSION_DENIED'
  | 'GIT_FAILED';

/** Exit code for an unexpected (non-AppError) failure. */
export const INTERNAL_EXIT_CODE = 1;

const EXIT_CODES: Readonly<Record<ErrorCode, number>> = {
  TOTALS_MISMATCH: INTERNAL_EXIT_CODE,
  USAGE: 2,
  CONFIG_INVALID: 3,
  IGNORE_PATTERN_INVALID: 4,
  ALIAS_CONFLICT: 5,
  GIT_MISSING: 6,
  GIT_TOO_OLD: 7,
  NOT_A_CLONE: 8,
  INCOMPLETE_CLONE: 9,
  OUTPUT_INSIDE_REPO: 10,
  PERMISSION_DENIED: 11,
  GIT_FAILED: 12,
};

export class AppError extends Error {
  override readonly name = 'AppError';

  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export function exitCodeFor(code: ErrorCode): number {
  return EXIT_CODES[code];
}

/**
 * A git command failed during the analysis (GIT_FAILED). The git adapter raises it with the
 * subcommand and git's first stderr line; the pipeline re-raises it with the sample point.
 */
export class GitFailedError extends AppError {
  constructor(
    readonly subcommand: string,
    readonly detail: string,
    message = `git ${subcommand} failed: ${detail}`,
  ) {
    super('GIT_FAILED', message);
  }
}
