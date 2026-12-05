import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { createOutputAdapter, removePendingTemps } from '../../../src/report/output.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-out-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const out = createOutputAdapter();
const isRoot = process.getuid?.() === 0;

describe('report/output — createOutputAdapter', () => {
  it('writes a new report and says nothing was replaced (AC-01)', async () => {
    const target = join(root, 'new.html');
    expect(await out.writeAtomic(target, '<p>one</p>')).toEqual({ replaced: false });
    expect(readFileSync(target, 'utf8')).toBe('<p>one</p>');
    expect(readdirSync(root).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('replaces an existing report and says so (AC-02)', async () => {
    const target = join(root, 'again.html');
    writeFileSync(target, 'old');
    expect(await out.writeAtomic(target, 'new')).toEqual({ replaced: true });
    expect(readFileSync(target, 'utf8')).toBe('new');
  });

  it('replaces a read-only report file in a writable folder (POSIX rename)', async () => {
    const target = join(root, 'readonly.html');
    writeFileSync(target, 'old');
    chmodSync(target, 0o444);
    expect(await out.writeAtomic(target, 'new')).toEqual({ replaced: true });
    expect(readFileSync(target, 'utf8')).toBe('new');
  });

  it.skipIf(isRoot)('leaves an existing report byte-identical and no temp file when the write fails (AC-02b)', async () => {
    const dir = join(root, 'locked');
    mkdirSync(dir);
    const target = join(dir, 'r.html');
    writeFileSync(target, 'precious bytes');
    const before = statSync(target).mtimeMs;
    chmodSync(dir, 0o555);
    try {
      await expect(out.writeAtomic(target, 'new')).rejects.toThrow();
      expect(readFileSync(target, 'utf8')).toBe('precious bytes');
      expect(statSync(target).mtimeMs).toBe(before);
      expect(readdirSync(dir)).toEqual(['r.html']);
    } finally {
      chmodSync(dir, 0o755);
    }
  });

  it('removes pending temp files on demand (interrupt cleanup)', () => {
    expect(() => removePendingTemps()).not.toThrow();
  });

  it('probes writability: writable, missing and unwritable folders (AC-19)', async () => {
    expect(await out.probeWritable(root)).toBeUndefined();
    expect(await out.probeWritable(join(root, 'missing'))).toBe('the folder does not exist');
    if (!isRoot) {
      const ro = join(root, 'ro');
      mkdirSync(ro);
      chmodSync(ro, 0o555);
      try {
        expect(await out.probeWritable(ro)).toBe('permission denied');
      } finally {
        chmodSync(ro, 0o755);
      }
    }
  });

  it('answers isDirectory and realpath', async () => {
    const link = join(root, 'link');
    symlinkSync(root, link);
    expect(await out.isDirectory(root)).toBe(true);
    expect(await out.isDirectory(join(root, 'new.html'))).toBe(false);
    expect(await out.isDirectory(join(root, 'nope'))).toBe(false);
    expect(await out.realpath(link)).toBe(root);
    expect(await out.realpath(join(root, 'nope'))).toBeUndefined();
    expect(existsSync(link)).toBe(true);
  });
});
