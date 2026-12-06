/**
 * The one empty temporary folder per run (sad.md §8 Temporary files): the empty work tree for the
 * identity pass and the binary check, so nothing in the analysed repository's working folder
 * (an uncommitted .mailmap or .gitattributes) can affect the figures. A temp folder that cannot be
 * created is PERMISSION_DENIED naming the OS temp directory (contracts/cli.md §6 row 11, review H-07).
 */
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';
import { writeReason } from '../shared/writeReason.js';

export function createEmptyWorkTree(): string {
  const base = tmpdir();
  try {
    return realpathSync(mkdtempSync(join(base, 'lcc-empty-')));
  } catch (err) {
    throw new AppError('PERMISSION_DENIED', `cannot write ${quoteForTerminal(base)}: ${writeReason(err)}`);
  }
}

/** Best effort; never throws. */
export function removeEmptyWorkTree(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // best effort
  }
}
