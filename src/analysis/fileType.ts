/** File type = the lower-cased extension after the last dot of the file name (AC-03b). */
import type { RelPath } from '../shared/types.js';

export const NO_EXTENSION = '(no extension)';

export function fileTypeOf(path: RelPath): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  // No dot, a dot only as the first character (.eslintrc), or a trailing dot (file.).
  if (dot <= 0 || dot === name.length - 1) return NO_EXTENSION;
  return name.slice(dot).toLowerCase();
}
