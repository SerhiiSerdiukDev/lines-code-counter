/**
 * The output adapter (satisfies pipeline's OutputPort structurally): folder probes and the one
 * write — a temporary file beside the target renamed over it, so a failure never touches an
 * existing report (AC-02, AC-02b, AC-19).
 */
import { constants, unlinkSync } from 'node:fs';
import { access, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';

import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';

/** Temp files written but not yet renamed; removed on interrupt. */
const pending = new Set<string>();

/** Best-effort removal of temp files left by an interrupted write (SIGINT/SIGTERM). */
export function removePendingTemps(): void {
  for (const temp of pending) {
    try {
      unlinkSync(temp);
    } catch {
      // already gone
    }
    pending.delete(temp);
  }
}

function reasonOf(err: unknown): string {
  const code = (err as NodeJS.ErrnoException).code;
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') return 'permission denied';
  if (code === 'ENOENT') return 'the folder does not exist';
  return code ?? (err instanceof Error ? err.message : String(err));
}

export interface OutputAdapter {
  isDirectory(path: string): Promise<boolean>;
  realpath(path: string): Promise<string | undefined>;
  probeWritable(dir: string): Promise<string | undefined>;
  writeAtomic(path: string, content: string): Promise<{ readonly replaced: boolean }>;
}

export function createOutputAdapter(): OutputAdapter {
  return {
    async isDirectory(path) {
      try {
        return (await stat(path)).isDirectory();
      } catch {
        return false;
      }
    },

    async realpath(path) {
      try {
        return await realpath(path);
      } catch {
        return undefined;
      }
    },

    async probeWritable(dir) {
      try {
        if (!(await stat(dir)).isDirectory()) return 'it is not a folder';
        await access(dir, constants.W_OK | constants.X_OK);
        return undefined;
      } catch (err) {
        return reasonOf(err);
      }
    },

    async writeAtomic(path, content) {
      const dir = dirname(path);
      const temp = join(dir, `.${basename(path)}.${process.pid}.tmp`);
      const replaced = await stat(path).then(
        (s) => s.isFile(),
        () => false,
      );
      pending.add(temp);
      try {
        await writeFile(temp, content, { encoding: 'utf8', flag: 'wx', mode: 0o644 });
        await rename(temp, path);
        pending.delete(temp);
        return { replaced };
      } catch (err) {
        await unlink(temp).catch(() => undefined);
        pending.delete(temp);
        const code = (err as NodeJS.ErrnoException).code;
        if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS' || code === 'ENOENT') {
          throw new AppError('PERMISSION_DENIED', `cannot write ${quoteForTerminal(dir)}: ${reasonOf(err)}`);
        }
        throw err;
      }
    },
  };
}
