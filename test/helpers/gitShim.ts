/**
 * A `git` on PATH that logs every call's arguments and then runs the real git, or answers
 * `--version` with a fixed text (to fake an old git). For proving which git queries ran (review H-09).
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';

export interface GitShim {
  readonly env: NodeJS.ProcessEnv;
  /** Every call so far, one argument string per call. */
  calls(): string[];
}

const realGit = (): string => execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();

/** Single-quotes a value for /bin/sh. */
const sh = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;

export function createGitShim(dir: string, opts: { version?: string } = {}): GitShim {
  const bin = join(dir, 'shim-bin');
  const log = join(dir, 'git-calls.log');
  mkdirSync(bin, { recursive: true });
  const fake = opts.version === undefined ? '' : `if [ "$1" = "--version" ]; then echo ${sh(opts.version)}; exit 0; fi\n`;
  writeFileSync(join(bin, 'git'), `#!/bin/sh\nprintf '%s\\n' "$*" >> ${sh(log)}\n${fake}exec ${sh(realGit())} "$@"\n`);
  chmodSync(join(bin, 'git'), 0o755);
  return {
    env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH ?? ''}` },
    calls: () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((l) => l !== '') : []),
  };
}

/** Calls that read history or file contents: anything beyond the version and repository probes. */
export function historyQueries(calls: readonly string[]): string[] {
  return calls.filter((c) => /(^|\s)(log|rev-list|blame|ls-tree|diff|cat-file|show)(\s|$)/.test(c));
}
