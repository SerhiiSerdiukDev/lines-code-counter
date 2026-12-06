import { describe, expect, it } from 'vitest';

import type { ProgressEvent } from '../../../src/pipeline/ports.js';
import { createProgress } from '../../../src/pipeline/progress.js';

function setup() {
  let now = 0;
  const events: [number, ProgressEvent][] = [];
  const progress = createProgress({ now: () => now }, (e) => events.push([now, e]));
  const at = (ms: number) => {
    now = ms;
  };
  return { progress, events, at };
}

const ev = (done: number): ProgressEvent => ({ phase: 'sampling', counts: [{ done, total: 72, unit: 'sample points' }] });

describe('pipeline/progress — createProgress', () => {
  it('stays silent for a run shorter than 10 s', () => {
    const { progress, events, at } = setup();
    for (let t = 0; t < 10_000; t += 500) {
      at(t);
      progress.report(ev(t / 500));
      progress.heartbeat();
    }
    expect(events).toEqual([]);
  });

  it('emits once 10 s have passed, then at most every 5 s, with the latest state', () => {
    const { progress, events, at } = setup();
    for (let t = 0; t <= 21_000; t += 1_000) {
      at(t);
      progress.report(ev(t / 1000));
    }
    expect(events.map(([t]) => t)).toEqual([10_000, 15_000, 20_000]);
    expect(events[0]?.[1]).toEqual(ev(10));
  });

  it('heartbeat re-emits the latest state when no update arrives for a long step', () => {
    const { progress, events, at } = setup();
    progress.report(ev(1));
    at(9_000);
    progress.heartbeat();
    at(10_000);
    progress.heartbeat();
    at(14_000);
    progress.heartbeat();
    at(15_000);
    progress.heartbeat();
    expect(events).toEqual([
      [10_000, ev(1)],
      [15_000, ev(1)],
    ]);
  });

  it('heartbeat is silent before any state exists', () => {
    const { progress, events, at } = setup();
    at(20_000);
    progress.heartbeat();
    expect(events).toEqual([]);
  });
});
