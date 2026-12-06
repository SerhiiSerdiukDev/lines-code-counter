/** Command-line parsing (contracts/cli.md §3) with node:util parseArgs. */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { defaultJobs, type RunOptions } from '../config/options.js';
import { AppError } from '../shared/errors.js';
import { USAGE_LINE } from './help.js';

export type ParsedArgs =
  | { readonly kind: 'help' }
  | { readonly kind: 'version' }
  | { readonly kind: 'run'; readonly options: RunOptions };

const OPTIONS = {
  output: { type: 'string', short: 'o' },
  config: { type: 'string', short: 'c' },
  ignore: { type: 'string', short: 'i', multiple: true },
  jobs: { type: 'string', short: 'j' },
  verbose: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;

function usage(reason: string): AppError {
  return new AppError('USAGE', `${reason.replace(/\.$/, '')}. ${USAGE_LINE}`);
}

/** Parses argv; relative paths resolve against `cwd`. Throws USAGE. */
export function parseCliArgs(argv: readonly string[], cwd: string): ParsedArgs {
  // --version and --help short-circuit before the other options are validated.
  const loose = parseArgs({ args: [...argv], options: OPTIONS, strict: false, allowPositionals: true }).values;
  if (loose.version === true) return { kind: 'version' };
  if (loose.help === true) return { kind: 'help' };

  let parsed;
  try {
    parsed = parseArgs({ args: [...argv], options: OPTIONS, strict: true, allowPositionals: true });
  } catch (err) {
    throw usage(err instanceof Error ? err.message : String(err));
  }
  const { values, positionals } = parsed;

  if (positionals.length !== 1) {
    throw usage(positionals.length === 0 ? 'missing <repo>' : `expected exactly one <repo>, got ${positionals.length}`);
  }
  let jobs = defaultJobs();
  if (values.jobs !== undefined) {
    if (!/^[1-9][0-9]*$/.test(values.jobs)) {
      throw usage(`--jobs must be a whole number of at least 1, got ${JSON.stringify(values.jobs)}`);
    }
    jobs = Number(values.jobs);
  }

  const options: RunOptions = {
    repoPath: resolve(cwd, positionals[0] ?? ''),
    ...(values.output !== undefined && { outputPath: resolve(cwd, values.output) }),
    ...(values.config !== undefined && { configPath: resolve(cwd, values.config) }),
    ignore: values.ignore ?? [],
    jobs,
    verbose: values.verbose === true,
  };
  return { kind: 'run', options };
}
