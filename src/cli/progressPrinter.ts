/** Prints pipeline progress to stderr (contracts/cli.md §5): in place on a TTY, else one line each. */
import type { ProgressEvent, ProgressSink } from '../pipeline/ports.js';

export function formatProgress(event: ProgressEvent): string {
  const counts = event.counts.map((c) => `${c.done}/${c.total} ${c.unit}`).join(', ');
  return counts === '' ? `lcc: ${event.phase}` : `lcc: ${event.phase} ${counts}`;
}

export interface ProgressPrinter {
  readonly sink: ProgressSink;
  /** Ends an in-place line so the next stderr line starts clean. */
  finish(): void;
}

export function createProgressPrinter(write: (text: string) => void, isTTY: boolean): ProgressPrinter {
  let open = false;
  return {
    sink(event) {
      if (isTTY) {
        write(`\r\u001b[2K${formatProgress(event)}`);
        open = true;
      } else {
        write(`${formatProgress(event)}\n`);
      }
    },
    finish() {
      if (open) write('\n');
      open = false;
    },
  };
}
