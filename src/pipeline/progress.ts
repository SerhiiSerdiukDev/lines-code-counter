/**
 * Progress cadence (sad.md §8 Progress; spec §6): silent for the first 10 s, then the latest
 * state at most every 5 s. `heartbeat()` re-emits it during a long step with no updates.
 */
import type { Clock, ProgressEvent, ProgressSink } from './ports.js';

export const PROGRESS_START_MS = 10_000;
export const PROGRESS_EVERY_MS = 5_000;

export interface Progress {
  report(event: ProgressEvent): void;
  heartbeat(): void;
}

export function createProgress(clock: Clock, sink: ProgressSink): Progress {
  const start = clock.now();
  let latest: ProgressEvent | undefined;
  let lastEmit: number | undefined;

  const maybeEmit = (): void => {
    if (latest === undefined) return;
    const now = clock.now();
    if (now - start < PROGRESS_START_MS) return;
    if (lastEmit !== undefined && now - lastEmit < PROGRESS_EVERY_MS) return;
    lastEmit = now;
    sink(latest);
  };

  return {
    report(event) {
      latest = event;
      maybeEmit();
    },
    heartbeat: maybeEmit,
  };
}
