/**
 * The output adapter (satisfies pipeline's OutputPort structurally): folder probes and the one
 * write — a temporary file beside the target renamed over it, so a failure never touches an
 * existing report (AC-02, AC-02b, AC-19).
 */
import { randomBytes } from 'node:crypto';
import { constants, unlinkSync } from 'node:fs';
import { access, open, realpath, rename, stat, unlink, type FileHandle } from 'node:fs/promises';
import { dirname, join } from 'node:path';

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
  if (code === 'ENOSPC') return 'no space left on the device';
  return code ?? (err instanceof Error ? err.message : String(err));
}

/** A new report is private to its owner; a replaced one keeps its mode (review F-16). */
const NEW_REPORT_MODE = 0o600;
const TEMP_ATTEMPTS = 5;

/** Write failures the team lead can act on → PERMISSION_DENIED "cannot write …" (review F-19, G-08). */
export function writeError(dir: string, path: string, err: unknown): unknown {
  const code = (err as NodeJS.ErrnoException).code;
  const cannotWrite = (where: string, reason: string): AppError =>
    new AppError('PERMISSION_DENIED', `cannot write ${quoteForTerminal(where)}: ${reason}`);
  if (code === 'EISDIR' || code === 'ENOTEMPTY' || code === 'EEXIST') return cannotWrite(path, 'it is a folder');
  if (code === 'ENAMETOOLONG') return cannotWrite(path, 'the file name is too long');
  if (code === 'EFBIG') return cannotWrite(path, 'the file is too large');
  if (code === 'EDQUOT') return cannotWrite(dir, 'the disk quota is exceeded');
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS' || code === 'ENOENT' || code === 'ENOSPC') {
    return cannotWrite(dir, reasonOf(err));
  }
  return err;
}

/**
 * Creates a fresh temp file beside `path` under an unpredictable, fixed-length name; never opens an existing one.
 * The name is registered for interrupt cleanup before the file exists, so no moment has the file
 * on disk but unknown to `removePendingTemps`; a name that turns out to be taken is unregistered.
 */
async function createTemp(path: string): Promise<{ temp: string; handle: FileHandle }> {
  for (let attempt = 1; ; attempt += 1) {
    // A fixed-length name, so a target name near the file-system limit still fits (review G-08).
    const temp = join(dirname(path), `.lcc-${randomBytes(8).toString('hex')}.tmp`);
    pending.add(temp);
    try {
      return { temp, handle: await open(temp, 'wx', NEW_REPORT_MODE) };
    } catch (err) {
      pending.delete(temp);
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST' || attempt === TEMP_ATTEMPTS) throw err;
    }
  }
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
      const existing = await stat(path).catch(() => undefined);
      const replaced = existing?.isFile() === true;
      const mode = existing !== undefined && replaced ? existing.mode & 0o7777 : NEW_REPORT_MODE;
      let temp: string | undefined;
      try {
        const created = await createTemp(path);
        temp = created.temp;
        try {
          await created.handle.writeFile(content, 'utf8');
          await created.handle.chmod(mode);
        } finally {
          await created.handle.close();
        }
        await rename(temp, path);
        pending.delete(temp);
        return { replaced };
      } catch (err) {
        // Only a temp file this call created is ever removed.
        if (temp !== undefined) {
          await unlink(temp).catch(() => undefined);
          pending.delete(temp);
        }
        throw writeError(dir, path, err);
      }
    },
  };
}
