#!/usr/bin/env node
/**
 * lcc — composition root. The only place modules are wired together:
 * cli → git → analysis → report. AppError → one stderr line + mapped exit code.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { AppError, exitCodeFor, INTERNAL_EXIT_CODE } from '../shared/errors.js';

const USAGE = 'Usage: lcc [--version] [--help] [--verbose]';

interface Io {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

const defaultIo: Io = {
  stdout: (line) => process.stdout.write(`${line}\n`),
  stderr: (line) => process.stderr.write(`${line}\n`),
};

function readVersion(): string {
  // dist/cli/main.js and src/cli/main.ts both sit two levels below package.json.
  const pkgUrl = new URL('../../package.json', import.meta.url);
  const pkg = JSON.parse(readFileSync(pkgUrl, 'utf8')) as { version: string };
  return pkg.version;
}

function parse(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      strict: true,
      allowPositionals: false,
      options: {
        version: { type: 'boolean', short: 'v' },
        help: { type: 'boolean', short: 'h' },
        verbose: { type: 'boolean' },
      },
    }).values;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new AppError('USAGE', `${reason}. ${USAGE}`);
  }
}

/** Runs the CLI and returns the process exit code. Never calls process.exit. */
export function run(argv: readonly string[], io: Io = defaultIo): number {
  const verbose = argv.includes('--verbose');
  try {
    const options = parse(argv);
    if (options.version) {
      io.stdout(readVersion());
      return 0;
    }
    if (options.help) {
      io.stdout(USAGE);
      return 0;
    }
    io.stdout(USAGE);
    return 0;
  } catch (err) {
    if (err instanceof AppError) {
      io.stderr(`lcc: ${err.message}`);
      return exitCodeFor(err.code);
    }
    const message = err instanceof Error ? err.message : String(err);
    io.stderr(`lcc: internal error: ${message}`);
    if (verbose && err instanceof Error && err.stack) io.stderr(err.stack);
    return INTERNAL_EXIT_CODE;
  }
}

function isEntryPoint(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
}

if (isEntryPoint()) {
  process.exitCode = run(process.argv.slice(2));
}
