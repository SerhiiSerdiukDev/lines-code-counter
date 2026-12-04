/**
 * The one error type the tool throws on purpose. `src/cli/main.ts` catches it,
 * prints `message` as a single stderr line and exits with `exitCodeFor(code)`.
 * Anything else that escapes is an internal error (exit 1, stack only with --verbose).
 */
export type ErrorCode = 'USAGE';

const EXIT_CODES: Readonly<Record<ErrorCode, number>> = {
  USAGE: 2,
};

/** Exit code for an unexpected (non-AppError) failure. */
export const INTERNAL_EXIT_CODE = 1;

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
