/** The plain reason a file or folder could not be created, from a Node.js file-system error. */
export function writeReason(err: unknown): string {
  const code = (err as NodeJS.ErrnoException).code;
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') return 'permission denied';
  if (code === 'ENOENT') return 'the folder does not exist';
  if (code === 'ENOSPC') return 'no space left on the device';
  return code ?? (err instanceof Error ? err.message : String(err));
}
