import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { createOutputAdapter, removePendingTemps, writeError } from '../../../src/report/output.js';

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

  it('creates a new report readable by its owner only (review F-16)', async () => {
    const target = join(root, 'private.html');
    await out.writeAtomic(target, 'x');
    expect(statSync(target).mode & 0o777).toBe(0o600);
  });

  it("keeps a replaced report's permission bits (review F-16)", async () => {
    for (const mode of [0o600, 0o640, 0o644]) {
      const target = join(root, `mode-${mode.toString(8)}.html`);
      writeFileSync(target, 'old');
      chmodSync(target, mode);
      await out.writeAtomic(target, 'new');
      expect(statSync(target).mode & 0o777).toBe(mode);
    }
  });

  it('never touches a file that happens to have the old predictable temp name (review F-19)', async () => {
    const dir = join(root, 'squat');
    mkdirSync(dir);
    const squatter = join(dir, `.r.html.${process.pid}.tmp`);
    writeFileSync(squatter, 'not ours');
    expect(await out.writeAtomic(join(dir, 'r.html'), 'report')).toEqual({ replaced: false });
    expect(readFileSync(squatter, 'utf8')).toBe('not ours');
    expect(readFileSync(join(dir, 'r.html'), 'utf8')).toBe('report');
  });

  it('reports a folder at the target as "cannot write" and leaves no temp file (review F-19, F-20)', async () => {
    const dir = join(root, 'folder-target');
    mkdirSync(join(dir, 'r.html'), { recursive: true });
    writeFileSync(join(dir, 'r.html', 'keep.txt'), 'keep');
    const err = await out.writeAtomic(join(dir, 'r.html'), 'report').catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'PERMISSION_DENIED', message: `cannot write ${JSON.stringify(join(dir, 'r.html'))}: it is a folder` });
    expect(readdirSync(dir)).toEqual(['r.html']);
    expect(readdirSync(join(dir, 'r.html'))).toEqual(['keep.txt']);
  });

  it('removes the temp file of a write still in progress (interrupt cleanup, review F-20)', async () => {
    const dir = join(root, 'interrupt');
    mkdirSync(dir);
    const temps = (): string[] => readdirSync(dir).filter((f) => f.endsWith('.tmp'));
    const write = out.writeAtomic(join(dir, 'r.html'), 'x'.repeat(256 * 1024 * 1024)).catch(() => undefined);
    while (temps().length === 0) await new Promise((r) => setImmediate(r));
    // A fixed-length temp name, whatever the target's length (review G-08).
    expect(temps()).toEqual([expect.stringMatching(/^\.lcc-[0-9a-f]{16}\.tmp$/)]);
    removePendingTemps();
    expect(temps()).toEqual([]);
    await write;
    expect(temps()).toEqual([]);
  });

  it('writes a report whose name is 240 bytes long (review G-08)', async () => {
    const dir = join(root, 'long');
    mkdirSync(dir);
    const name = `${'r'.repeat(235)}.html`;
    expect(await out.writeAtomic(join(dir, name), 'report')).toEqual({ replaced: false });
    expect(readdirSync(dir)).toEqual([name]);
  });

  it('reports a name past the file-system limit as "cannot write" and leaves no temp file (review G-08)', async () => {
    const dir = join(root, 'too-long');
    mkdirSync(dir);
    const path = join(dir, `${'r'.repeat(300)}.html`);
    const err = await out.writeAtomic(path, 'report').catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'PERMISSION_DENIED', message: `cannot write ${JSON.stringify(path)}: the file name is too long` });
    expect(readdirSync(dir)).toEqual([]);
  });

  it('maps a full quota and a too-large file to "cannot write" (review G-08)', () => {
    const fail = (code: string): unknown => writeError('/out', '/out/r.html', Object.assign(new Error(code), { code }));
    expect(fail('EDQUOT')).toMatchObject({ code: 'PERMISSION_DENIED', message: 'cannot write "/out": the disk quota is exceeded' });
    expect(fail('EFBIG')).toMatchObject({ code: 'PERMISSION_DENIED', message: 'cannot write "/out/r.html": the file is too large' });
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
