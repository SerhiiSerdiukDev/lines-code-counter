import { describe, expect, it } from 'vitest';

import { run } from '../../../src/cli/main.js';

/** An unexpected error is exit 1 with one `lcc: internal error: …` line; the stack only with --verbose (cli.md §6 row 1, review H-09). */
describe('cli/main — run() on an unexpected error', () => {
  const capture = (): { lines: string[]; io: Parameters<typeof run>[1] } => {
    const lines: string[] = [];
    return {
      lines,
      io: {
        stdout: () => {
          throw new Error('stdout is gone');
        },
        stderr: (line) => lines.push(line),
      },
    };
  };

  it('returns exit 1 with one internal-error line and no stack', async () => {
    const { lines, io } = capture();
    await expect(run(['--version'], io)).resolves.toBe(1);
    expect(lines).toEqual(['lcc: internal error: stdout is gone']);
  });

  it('adds the stack only with --verbose', async () => {
    const { lines, io } = capture();
    await expect(run(['--version', '--verbose'], io)).resolves.toBe(1);
    expect(lines[0]).toBe('lcc: internal error: stdout is gone');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/^Error: stdout is gone\n\s+at /);
  });
});
