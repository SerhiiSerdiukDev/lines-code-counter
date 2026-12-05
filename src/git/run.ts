/**
 * The git process runner (sad.md §8 Git process isolation). Argument arrays only, never a shell.
 * Every child runs with the team lead's global and system configuration off, inherited GIT_*
 * variables removed, optional locks off, lazy fetching off and fsmonitor off.
 */
import { spawn } from 'node:child_process';
import { devNull } from 'node:os';

import { AppError } from '../shared/errors.js';

export interface GitOptions {
  /** Working directory of the git child. */
  readonly cwd: string;
  /** Exit codes other than 0 that mean success (e.g. 1 for `config --get`). */
  readonly okExitCodes?: readonly number[];
  /** Extra environment (e.g. GIT_ATTR_SOURCE); applied after isolation. */
  readonly env?: Readonly<Record<string, string>>;
  /** Skip the isolation flags — only for `git --version`, which must run on any git. */
  readonly plain?: boolean;
  /** Record separator of stdout: newline (default) or NUL for `-z` output. */
  readonly separator?: '\n' | '\0';
  /** Text written to git's stdin (e.g. object names for `cat-file --batch`). */
  readonly input?: string;
}

/** Global options every analysis command gets (all supported since MIN_GIT_VERSION). */
const ISOLATION_ARGS = ['--no-optional-locks', '--no-lazy-fetch', '-c', 'core.fsmonitor=false'];

/** A git command failed during the analysis. The pipeline adds the sample-point context. */
export class GitFailedError extends AppError {
  constructor(
    readonly subcommand: string,
    readonly detail: string,
  ) {
    super('GIT_FAILED', `git ${subcommand} failed: ${detail}`);
  }
}

function gitMissing(): AppError {
  return new AppError('GIT_MISSING', 'git was not found on PATH; install git and make sure the git command is reachable');
}

/** The isolated environment: no inherited GIT_*, no personal or system configuration. */
export function isolatedEnv(extra: Readonly<Record<string, string>> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) if (!key.startsWith('GIT_')) env[key] = value;
  return {
    ...env,
    GIT_CONFIG_GLOBAL: devNull,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_NO_LAZY_FETCH: '1',
    GIT_TERMINAL_PROMPT: '0',
    LC_ALL: 'C',
    ...extra,
  };
}

/** First stderr line with control characters made visible, so git output cannot drive the terminal. */
function firstLine(stderr: string): string {
  const line = stderr.split('\n').find((l) => l.trim() !== '') ?? 'no error output';
  // eslint-disable-next-line no-control-regex
  return line.trim().replace(/[\u0000-\u001f\u007f-\u009f]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function subcommandOf(args: readonly string[]): string {
  return args.find((a) => !a.startsWith('-')) ?? 'git';
}

/**
 * Runs git and streams stdout to `onLine` one record at a time (without its separator).
 * Resolves when git exits successfully.
 */
export function streamGit(args: readonly string[], opts: GitOptions, onLine: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const fullArgs = opts.plain === true ? [...args] : [...ISOLATION_ARGS, ...args];
    const child = spawn('git', fullArgs, {
      cwd: opts.cwd,
      env: isolatedEnv(opts.env),
      stdio: 'pipe',
    });
    child.stdin.on('error', () => undefined); // a failing child reports through its exit code
    child.stdin.end(opts.input);
    let stderr = '';
    let settled = false;
    const fail = (err: Error): void => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(err);
    };
    child.on('error', (err: NodeJS.ErrnoException) => {
      fail(err.code === 'ENOENT' ? gitMissing() : err);
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      if (stderr.length < 64 * 1024) stderr += chunk;
    });
    const separator = opts.separator ?? '\n';
    let pending = '';
    const emit = (record: string): void => {
      if (settled) return;
      try {
        onLine(record);
      } catch (err) {
        fail(err instanceof Error ? err : new Error(String(err)));
      }
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      const parts = (pending + chunk).split(separator);
      pending = parts.pop() ?? '';
      for (const part of parts) emit(part);
    });
    const exited = new Promise<number | null>((r) => child.on('close', (code) => r(code)));
    const drained = new Promise<void>((r) =>
      child.stdout.on('end', () => {
        if (pending !== '') emit(pending);
        pending = '';
        r();
      }),
    );
    void Promise.all([exited, drained]).then(([code]) => {
      if (settled) return;
      if (code === 0 || (code !== null && opts.okExitCodes?.includes(code) === true)) {
        settled = true;
        resolve();
      } else {
        fail(new GitFailedError(subcommandOf(args), firstLine(stderr)));
      }
    });
  });
}

/** Runs git and returns its whole stdout. For small outputs; stream anything large. */
export async function runGit(args: readonly string[], opts: GitOptions): Promise<string> {
  const lines: string[] = [];
  await streamGit(args, opts, (line) => lines.push(line));
  return lines.length === 0 ? '' : `${lines.join('\n')}\n`;
}

/** Runs git and returns stdout as raw bytes (for blob contents). */
export function runGitBuffer(args: readonly string[], opts: GitOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn('git', [...ISOLATION_ARGS, ...args], {
      cwd: opts.cwd,
      env: isolatedEnv(opts.env),
      stdio: 'pipe',
    });
    const chunks: Buffer[] = [];
    let stderr = '';
    child.on('error', (err: NodeJS.ErrnoException) => {
      reject(err.code === 'ENOENT' ? gitMissing() : err);
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(opts.input);
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      if (stderr.length < 64 * 1024) stderr += chunk;
    });
    child.on('close', (code) => {
      if (code === 0 || (code !== null && opts.okExitCodes?.includes(code) === true)) resolve(Buffer.concat(chunks));
      else reject(new GitFailedError(subcommandOf(args), firstLine(stderr)));
    });
  });
}
