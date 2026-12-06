import { describe, expect, it } from 'vitest';

import { createProgressPrinter, formatProgress } from '../../../src/cli/progressPrinter.js';

/** The progress line format and its in-place rewrite on a terminal (contracts/cli.md §5, review H-09). */
describe('cli/progressPrinter', () => {
  const sampling = {
    phase: 'sampling' as const,
    counts: [
      { done: 3, total: 40, unit: 'sample points' },
      { done: 12, total: 250, unit: 'paths blamed' },
    ],
  };

  it('formats a phase alone, and a phase with its counts as done/total unit, comma-separated', () => {
    expect(formatProgress({ phase: 'reading history', counts: [] })).toBe('lcc: reading history');
    expect(formatProgress(sampling)).toBe('lcc: sampling 3/40 sample points, 12/250 paths blamed');
  });

  it('rewrites one line in place on a terminal and ends it once on finish', () => {
    const out: string[] = [];
    const printer = createProgressPrinter((t) => out.push(t), true);
    printer.sink({ phase: 'reading history', counts: [] });
    printer.sink(sampling);
    printer.finish();
    printer.finish();
    expect(out).toEqual(['\r\u001b[2Klcc: reading history', '\r\u001b[2Klcc: sampling 3/40 sample points, 12/250 paths blamed', '\n']);
  });

  it('prints one line per event when stderr is not a terminal, and adds nothing on finish', () => {
    const out: string[] = [];
    const printer = createProgressPrinter((t) => out.push(t), false);
    printer.sink({ phase: 'resolving authors', counts: [] });
    printer.sink(sampling);
    printer.finish();
    expect(out).toEqual(['lcc: resolving authors\n', 'lcc: sampling 3/40 sample points, 12/250 paths blamed\n']);
  });
});
