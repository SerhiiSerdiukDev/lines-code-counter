/**
 * The git process runner (sad.md §8 Git process isolation). Argument arrays only, never a shell.
 * Every child runs with the team lead's global and system configuration off, inherited GIT_*
 * variables removed, optional locks off, lazy fetching off and fsmonitor off.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { devNull } from 'node:os';

import { AppError, GitFailedError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';

export { GitFailedError };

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
  /**
   * Decode each record strictly as UTF-8 and hand a record that is not valid UTF-8 here instead
   * of to `onLine` (for path listings: a lossy name would never resolve in git again). Without it
   * records are decoded leniently (file contents in blame output may be in any encoding).
   */
  readonly onInvalidUtf8?: (raw: Buffer) => void;
}

/** Global options every analysis command gets (all supported since MIN_GIT_VERSION). */
const ISOLATION_ARGS = ['--no-optional-locks', '--no-lazy-fetch', '-c', 'core.fsmonitor=false'];

function gitMissing(): AppError {
  return new AppError('GIT_MISSING', 'git was not found on PATH; install git and make sure the git command is reachable');
}

/** The isolated environment: no inherited GIT_*, no personal or system configuration or attributes. */
export function isolatedEnv(extra: Readonly<Record<string, string>> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) if (!key.startsWith('GIT_')) env[key] = value;
  return {
    ...env,
    GIT_CONFIG_GLOBAL: devNull,
    GIT_CONFIG_NOSYSTEM: '1',
    // Personal and machine-wide attribute files change binary judgement (review F-09): the
    // personal one lives under XDG_CONFIG_HOME (a path that holds no folder here), the system one
    // is switched off.
    XDG_CONFIG_HOME: devNull,
    GIT_ATTR_NOSYSTEM: '1',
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

/** Spawn failures that mean the `git` on PATH cannot be started at all (AC-20, review F-04). */
const CANNOT_START = new Set(['ENOENT', 'EACCES', 'ENOTDIR', 'ELOOP']);

/**
 * Node reports a working folder it cannot enter, or one that is gone, with the same codes as a
 * missing binary, so GIT_MISSING is raised only when `cwd` is a folder this user can enter
 * (review G-04).
 */
function spawnError(err: NodeJS.ErrnoException, cwd: string): Error {
  if (err.code === undefined || !CANNOT_START.has(err.code)) return err;
  try {
    accessSync(cwd, constants.R_OK | constants.X_OK);
  } catch (cwdErr) {
    const code = (cwdErr as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return new AppError('NOT_A_CLONE', `${quoteForTerminal(cwd)} is not an analysable clone: the folder does not exist`);
    }
    const reason = code === 'EACCES' || code === 'EPERM' ? 'permission denied' : (code ?? 'cannot be entered');
    return new AppError('PERMISSION_DENIED', `cannot read ${quoteForTerminal(cwd)}: ${reason}`);
  }
  return gitMissing();
}

/**
 * Spawns git. Node throws some spawn failures (ENOTDIR, ELOOP) synchronously instead of emitting
 * `error`, so those are caught here and rejected through `spawnError` too (review G-03).
 */
function startGit(
  args: readonly string[],
  opts: GitOptions,
  reject: (err: Error) => void,
): ChildProcessWithoutNullStreams | undefined {
  try {
    return spawn('git', args, { cwd: opts.cwd, env: isolatedEnv(opts.env), stdio: 'pipe' });
  } catch (err) {
    reject(spawnError(err as NodeJS.ErrnoException, opts.cwd));
    return undefined;
  }
}

/** The git subcommand: the first argument that is neither an option nor the value of `-c`/`-C`. */
export function subcommandOf(args: readonly string[]): string {
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i] ?? '';
    if (a === '-c' || a === '-C') i += 1;
    else if (!a.startsWith('-')) return a;
  }
  return 'git';
}

/**
 * Runs git and streams stdout to `onLine` one record at a time (without its separator).
 * Resolves when git exits successfully.
 */
export function streamGit(args: readonly string[], opts: GitOptions, onLine: (line: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const fullArgs = opts.plain === true ? [...args] : [...ISOLATION_ARGS, ...args];
    const child = startGit(fullArgs, opts, reject);
    if (child === undefined) return;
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
      fail(spawnError(err, opts.cwd));
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      if (stderr.length < 64 * 1024) stderr += chunk;
    });
    const separator = (opts.separator ?? '\n').charCodeAt(0);
    const strict = opts.onInvalidUtf8 === undefined ? undefined : new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    let pending: Buffer = Buffer.alloc(0);
    const emit = (raw: Buffer): void => {
      if (settled) return;
      try {
        if (strict === undefined) {
          onLine(raw.toString('utf8'));
          return;
        }
        let record: string;
        try {
          record = strict.decode(raw);
        } catch {
          opts.onInvalidUtf8?.(raw);
          return;
        }
        onLine(record);
      } catch (err) {
        fail(err instanceof Error ? err : new Error(String(err)));
      }
    };
    child.stdout.on('data', (chunk: Buffer) => {
      let buf = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
      let at = buf.indexOf(separator);
      while (at >= 0) {
        emit(buf.subarray(0, at));
        buf = buf.subarray(at + 1);
        at = buf.indexOf(separator);
      }
      pending = Buffer.from(buf);
    });
    const exited = new Promise<number | null>((r) => child.on('close', (code) => r(code)));
    const drained = new Promise<void>((r) =>
      child.stdout.on('end', () => {
        if (pending.length > 0) emit(pending);
        pending = Buffer.alloc(0);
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
    const child = startGit([...ISOLATION_ARGS, ...args], opts, reject);
    if (child === undefined) return;
    const chunks: Buffer[] = [];
    let stderr = '';
    child.on('error', (err: NodeJS.ErrnoException) => {
      reject(spawnError(err, opts.cwd));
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
