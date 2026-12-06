/**
 * Progress cadence NFR (spec §6 "Progress feedback", review G-19, H-16): on a run slowed to about
 * 16 s by a `git` shim that delegates to the real git, plus one `blame` that stalls for 15 s after
 * the 11 s mark, a progress line appears at least every 10 s after the 10 s mark. The stall is
 * longer than the allowed gap, so only the heartbeat can keep the cadence. Opt-in (about 35 s):
 * set LCC_CADENCE=1. CI runs it on a schedule (.github/workflows/cadence.yml).
 */
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { cliEntry } from '../../helpers/buildCli.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const ENABLED = process.env.LCC_CADENCE === '1';
const TARGET_MS = 16_000;
/** One git step longer than the allowed gap (review H-16). */
const STALL_S = 15;
const STALL_AFTER_S = 11;
const START_MS = 10_000;
const MAX_GAP_MS = 10_000;

interface Timed {
  status: number | null;
  /** Milliseconds after spawn at which each progress line arrived. */
  progressAt: number[];
  exitAt: number;
  stderr: string;
}

/** Runs the built CLI with `bin` first on PATH, timing each stderr line as it arrives. */
function timedRun(bin: string, repoDir: string, out: string): Promise<Timed> {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const child = spawn(process.execPath, [cliEntry, '--jobs', '1', '-o', out, repoDir], {
      env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ''}` },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    const progressAt: number[] = [];
    let stderr = '';
    let pending = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      const at = performance.now() - t0;
      stderr += chunk;
      pending += chunk;
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) if (/^lcc: (reading history|resolving authors|sampling)/.test(line)) progressAt.push(at);
    });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, progressAt, exitAt: performance.now() - t0, stderr }));
  });
}

describe.skipIf(!ENABLED)('progress cadence on a slowed built-CLI run (spec §6, review G-19)', () => {
  let repo: TempRepo;
  let work: string;
  let bin: string;

  beforeAll(() => {
    repo = createTempRepo();
    const author = { name: 'Test User', email: 'tu@example.test' };
    for (let m = 0; m < 24; m += 1) {
      const month = `${2022 + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`;
      const files: Record<string, string> = {};
      for (let f = 0; f < 4; f += 1) files[`f${(m + f) % 10}.ts`] = `${month} ${f}\n`.repeat(3 + f);
      repo.commit(files, { author, date: `${month}-10T09:00:00Z`, message: month });
    }
    work = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-cadence-')));
    bin = join(work, 'bin');
    mkdirSync(bin);
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(work, { recursive: true, force: true });
  });

  it('prints a progress line at least every 10 s after the 10 s mark', { timeout: 120_000 }, async () => {
    const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
    const calls = join(work, 'calls');
    const delay = join(work, 'delay');
    const start = join(work, 'start');
    const stallOn = join(work, 'stall-on');
    const stalled = join(work, 'stalled');
    const shim = join(bin, 'git');
    writeFileSync(
      shim,
      [
        '#!/bin/sh',
        `echo x >> '${calls}'`,
        'now=$(date +%s)',
        `[ -f '${start}' ] || echo "$now" > '${start}'`,
        `if [ -f '${stallOn}' ] && [ ! -f '${stalled}' ]; then`,
        '  case " $* " in',
        `    *" blame "*) if [ $((now - $(cat '${start}'))) -ge ${STALL_AFTER_S} ]; then : > '${stalled}'; sleep ${STALL_S}; fi ;;`,
        '  esac',
        'fi',
        `sleep "$(cat '${delay}')"`,
        `exec '${realGit}' "$@"`,
        '',
      ].join('\n'),
    );
    chmodSync(shim, 0o755);

    // A first, unslowed run counts the git calls, so the delay spreads the run over about 25 s.
    writeFileSync(delay, '0');
    writeFileSync(calls, '');
    const counting = await timedRun(bin, repo.dir, join(work, 'count.html'));
    expect(counting.status).toBe(0);
    const count = readFileSync(calls, 'utf8').split('\n').filter((l) => l !== '').length;
    expect(count).toBeGreaterThan(20);
    writeFileSync(delay, (TARGET_MS / count / 1000).toFixed(3));
    rmSync(start);
    writeFileSync(stallOn, '');

    const run = await timedRun(bin, repo.dir, join(work, 'slow.html'));
    expect(run.status, run.stderr).toBe(0);
    // The long step really happened, so the check below cannot pass without the heartbeat.
    expect(existsSync(stalled)).toBe(true);
    expect(run.exitAt).toBeGreaterThan(START_MS + MAX_GAP_MS);
    const marks = [START_MS, ...run.progressAt.filter((at) => at >= START_MS), run.exitAt];
    const gaps = marks.slice(1).map((at, i) => at - (marks[i] ?? 0));
    expect(Math.max(...gaps), `progress at ${run.progressAt.map((t) => Math.round(t)).join(', ')} ms`).toBeLessThanOrEqual(MAX_GAP_MS);
  });
});
