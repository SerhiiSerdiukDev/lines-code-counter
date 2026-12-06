#!/usr/bin/env node
/**
 * lcc — composition root. The only place modules are wired together:
 * cli → pipeline (preflight, walk) → git / analysis → report. AppError → one stderr line +
 * mapped exit code. Never calls process.exit.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  binaryPaths,
  blameCounts,
  createEmptyWorkTree,
  createShadowGitDir,
  ignoreRevsArgs,
  lfsPointers,
  listTree,
  probeGitVersion,
  probeRepository,
  readIdentities,
  readTimeline,
  removeEmptyWorkTree,
  type RepositoryInfo,
  type ShadowGitDir,
  touchedPaths,
} from '../git/index.js';
import type { Clock, GitPort, OutputPort } from '../pipeline/index.js';
import { atPoint, preflight, runAnalysis } from '../pipeline/index.js';
import { createOutputAdapter, removePendingTemps, renderReport } from '../report/index.js';
import { AppError, exitCodeFor, INTERNAL_EXIT_CODE } from '../shared/errors.js';
import { parseCliArgs } from './args.js';
import { readConfigBytes } from './configBytes.js';
import { HELP_TEXT } from './help.js';
import { createProgressPrinter } from './progressPrinter.js';

export interface Io {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
  /** Raw stderr writes for the progress line. */
  progress?: (text: string) => void;
  isTTY?: boolean;
  cwd?: string;
}

const defaultIo: Io = {
  stdout: (line) => process.stdout.write(`${line}\n`),
  stderr: (line) => process.stderr.write(`${line}\n`),
  progress: (text) => process.stderr.write(text),
  isTTY: process.stderr.isTTY,
};

/** Cleanup for an interrupted run (SIGINT/SIGTERM); best effort. */
const cleanups = new Set<() => void>();

function readVersion(): string {
  // dist/cli/main.js and src/cli/main.ts both sit two levels below package.json.
  const pkgUrl = new URL('../../package.json', import.meta.url);
  const pkg = JSON.parse(readFileSync(pkgUrl, 'utf8')) as { version: string };
  return pkg.version;
}

const clock: Clock = { now: () => performance.now() };

/** Runs the CLI and resolves to the process exit code. Never calls process.exit. */
export async function run(argv: readonly string[], io: Io = defaultIo): Promise<number> {
  const verbose = argv.includes('--verbose');
  let emptyWorkTree: string | undefined;
  let pinFolder: string | undefined;
  let cleanedUp = false;
  // No temporary folder is created once cleanup has run: it would never be removed (review G-05).
  const fresh = (): string => {
    if (cleanedUp) throw new Error('the run has ended; no temporary folder is created');
    return createEmptyWorkTree();
  };
  const emptyDir = (): string => (emptyWorkTree ??= fresh());
  const pinDir = (): string => (pinFolder ??= fresh());
  // The binary check's shadow git directory lives inside the empty work tree, so cleanup removes
  // it with that folder; it is made once per run, never cached across runs (review H-15).
  let shadow: Promise<ShadowGitDir> | undefined;
  const shadowDir = (root: string, commonDir: string): Promise<ShadowGitDir> =>
    (shadow ??= createShadowGitDir(root, commonDir, emptyDir()));
  const cleanup = (): void => {
    cleanedUp = true;
    if (emptyWorkTree !== undefined) removeEmptyWorkTree(emptyWorkTree);
    if (pinFolder !== undefined) removeEmptyWorkTree(pinFolder);
    emptyWorkTree = undefined;
    pinFolder = undefined;
    shadow = undefined;
    removePendingTemps();
  };
  cleanups.add(cleanup);
  const printer = createProgressPrinter(io.progress ?? (() => undefined), io.isTTY === true);

  try {
    const cwd = io.cwd ?? process.cwd();
    const parsed = parseCliArgs(argv, cwd);
    if (parsed.kind === 'version') {
      io.stdout(readVersion());
      return 0;
    }
    if (parsed.kind === 'help') {
      io.stdout(HELP_TEXT);
      return 0;
    }
    const { options } = parsed;
    const configText = options.configPath === undefined ? undefined : readConfigBytes(options.configPath);

    // The repository found by preflight; the binary check takes its common dir from it (review H-15).
    let repository: RepositoryInfo | undefined;
    const git: GitPort = {
      probeVersion: () => probeGitVersion(),
      probeRepository: async (path) => (repository = await probeRepository(path)),
      readTimeline,
      readIdentities: (root, headSha) => readIdentities(root, headSha, emptyDir()),
      touchedPaths,
      listTree,
      binaryPaths: async (root, sha, paths) =>
        binaryPaths(root, sha, paths, await shadowDir(root, repository?.commonDir ?? join(root, '.git'))),
      lfsPointers,
      blameCounts,
    };
    const output: OutputPort = createOutputAdapter();

    const pre = await preflight(options, configText, { git, output }, cwd);
    // blame.ignoreRevsFile from HEAD's committed copies only (review F-10, G-02), settled before
    // the walk so a failure is one GIT_FAILED line at HEAD and cleanup still runs (review G-05).
    const { headSha, headDateUtc, root } = pre.repo;
    const blameArgs = await atPoint(headDateUtc.slice(0, 7), headSha, undefined, () => ignoreRevsArgs(root, headSha, pinDir));
    const analysisGit: GitPort = {
      ...git,
      blameCounts: (repoRoot, sha, path) => blameCounts(repoRoot, sha, path, blameArgs),
    };
    const { model, timings } = await runAnalysis(pre, analysisGit, { jobs: options.jobs, clock, progress: printer.sink });
    const renderStart = clock.now();
    const html = renderReport(model);
    const { replaced } = await output.writeAtomic(pre.reportPath, html);
    const renderMs = clock.now() - renderStart;

    printer.finish();
    io.stderr(replaced ? 'lcc: report written, replaced the existing file' : 'lcc: report written');
    if (options.verbose) {
      for (const t of [...timings, { phase: 'rendering', ms: renderMs }]) {
        io.stderr(`lcc: timing ${t.phase} ${Math.round(t.ms)} ms`);
      }
    }
    io.stdout(pre.reportPath);
    return 0;
  } catch (err) {
    printer.finish();
    if (err instanceof AppError) {
      io.stderr(`lcc: ${err.message}`);
      return exitCodeFor(err.code);
    }
    const message = err instanceof Error ? err.message : String(err);
    io.stderr(`lcc: internal error: ${message}`);
    if (verbose && err instanceof Error && err.stack) io.stderr(err.stack);
    return INTERNAL_EXIT_CODE;
  } finally {
    cleanup();
    cleanups.delete(cleanup);
  }
}

function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
}

if (isEntryPoint()) {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      for (const c of cleanups) c();
      // Re-raise with the default handler so the exit status reflects the signal.
      process.kill(process.pid, signal);
    });
  }
  void run(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
