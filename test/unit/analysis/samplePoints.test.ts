import { describe, expect, it } from 'vitest';

import { selectSamplePoints, utcMonthOf } from '../../../src/analysis/samplePoints.js';

// Timelines are newest → oldest, as `git rev-list --first-parent` prints them.
describe('analysis/samplePoints — utcMonthOf', () => {
  it('uses the UTC month, not the local one', () => {
    expect(utcMonthOf('2024-01-31T23:30:00-02:00')).toBe('2024-02');
    expect(utcMonthOf('2024-02-01T00:30:00+02:00')).toBe('2024-01');
    expect(utcMonthOf('2024-12-31T23:59:59Z')).toBe('2024-12');
  });
});

describe('analysis/samplePoints — selectSamplePoints (AC-08, AC-10)', () => {
  it('returns one point for a single-commit repository', () => {
    expect(selectSamplePoints([{ sha: 'a', committerDateUtc: '2024-03-10T00:00:00Z' }])).toEqual([
      { month: '2024-03', sha: 'a' },
    ]);
  });

  it('picks the last commit of each month, oldest to newest, ending at HEAD', () => {
    const timeline = [
      { sha: 'head', committerDateUtc: '2024-03-02T00:00:00Z' },
      { sha: 'feb2', committerDateUtc: '2024-02-20T00:00:00Z' },
      { sha: 'feb1', committerDateUtc: '2024-02-01T00:00:00Z' },
      { sha: 'jan', committerDateUtc: '2024-01-05T00:00:00Z' },
    ];
    expect(selectSamplePoints(timeline)).toEqual([
      { month: '2024-01', sha: 'jan' },
      { month: '2024-02', sha: 'feb2' },
      { month: '2024-03', sha: 'head' },
    ]);
  });

  it('fills a month with no commit with the previous commit (AC-10)', () => {
    const timeline = [
      { sha: 'apr', committerDateUtc: '2024-04-10T00:00:00Z' },
      { sha: 'jan', committerDateUtc: '2024-01-10T00:00:00Z' },
    ];
    expect(selectSamplePoints(timeline)).toEqual([
      { month: '2024-01', sha: 'jan' },
      { month: '2024-02', sha: 'jan' },
      { month: '2024-03', sha: 'jan' },
      { month: '2024-04', sha: 'apr' },
    ]);
  });

  it('spans several years with no gaps (AC-08)', () => {
    const timeline = [
      { sha: 'c', committerDateUtc: '2026-02-01T00:00:00Z' },
      { sha: 'b', committerDateUtc: '2025-06-01T00:00:00Z' },
      { sha: 'a', committerDateUtc: '2024-11-15T00:00:00Z' },
    ];
    const points = selectSamplePoints(timeline);
    expect(points).toHaveLength(16); // 2024-11 … 2026-02
    expect(points[0]).toEqual({ month: '2024-11', sha: 'a' });
    expect(points.at(-1)).toEqual({ month: '2026-02', sha: 'c' });
    expect(points.find((p) => p.month === '2025-01')).toEqual({ month: '2025-01', sha: 'a' });
    expect(points.find((p) => p.month === '2025-06')).toEqual({ month: '2025-06', sha: 'b' });
  });

  it('ends in the month of HEAD, whatever the month of the run', () => {
    const points = selectSamplePoints([{ sha: 'h', committerDateUtc: '2024-03-01T00:00:00Z' }]);
    expect(points.at(-1)?.month).toBe('2024-03');
  });

  it('does not let an out-of-order commit date reorder the timeline', () => {
    // 'late' was committed after 'mid' on the first-parent line but carries an earlier date.
    const timeline = [
      { sha: 'head', committerDateUtc: '2024-04-01T00:00:00Z' },
      { sha: 'late', committerDateUtc: '2024-01-20T00:00:00Z' },
      { sha: 'mid', committerDateUtc: '2024-03-01T00:00:00Z' },
      { sha: 'root', committerDateUtc: '2024-01-01T00:00:00Z' },
    ];
    // Walking back from HEAD, 'late' is the first commit dated on or before every month end
    // from January to March, so it is those months' point; 'mid' is never sampled.
    expect(selectSamplePoints(timeline)).toEqual([
      { month: '2024-01', sha: 'late' },
      { month: '2024-02', sha: 'late' },
      { month: '2024-03', sha: 'late' },
      { month: '2024-04', sha: 'head' },
    ]);
  });

  it('makes HEAD the last point even when an older commit carries a later date', () => {
    const timeline = [
      { sha: 'head', committerDateUtc: '2024-02-01T00:00:00Z' },
      { sha: 'future', committerDateUtc: '2024-05-01T00:00:00Z' },
      { sha: 'root', committerDateUtc: '2024-01-01T00:00:00Z' },
    ];
    expect(selectSamplePoints(timeline)).toEqual([
      { month: '2024-01', sha: 'root' },
      { month: '2024-02', sha: 'head' },
    ]);
  });

  it('crosses a year boundary month by month', () => {
    const timeline = [
      { sha: 'b', committerDateUtc: '2025-01-15T00:00:00Z' },
      { sha: 'a', committerDateUtc: '2024-11-15T00:00:00Z' },
    ];
    expect(selectSamplePoints(timeline).map((p) => p.month)).toEqual(['2024-11', '2024-12', '2025-01']);
  });

  it('rejects an empty timeline', () => {
    expect(() => selectSamplePoints([])).toThrow();
  });
});
