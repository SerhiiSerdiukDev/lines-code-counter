/**
 * The one empty temporary folder per run (sad.md §8 Temporary files): the empty work tree for the
 * identity pass and the binary check, so nothing in the analysed repository's working folder
 * (an uncommitted .mailmap or .gitattributes) can affect the figures.
 */
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function createEmptyWorkTree(): string {
  return realpathSync(mkdtempSync(join(tmpdir(), 'lcc-empty-')));
}

/** Best effort; never throws. */
export function removeEmptyWorkTree(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // best effort
  }
}
