/** Run options and their defaults (contracts/cli.md §3). Pure; no file system access. */
import { availableParallelism } from 'node:os';
import { basename, join, resolve } from 'node:path';

/** One run's options after argument parsing; every path is absolute. */
export interface RunOptions {
  readonly repoPath: string;
  readonly outputPath?: string;
  readonly configPath?: string;
  /** Command-line ignore patterns, in flag order. */
  readonly ignore: readonly string[];
  /** Cap on concurrent `git blame` processes. */
  readonly jobs: number;
  readonly verbose: boolean;
}

/** Default `--jobs`: the number of available CPUs. */
export function defaultJobs(): number {
  return availableParallelism();
}

/** `<repo-name>`: the root folder's name, sanitised for a file name. */
export function repoName(rootPath: string): string {
  const name = basename(rootPath.replace(/[/\\]+$/, ''))
    .replace(/[^A-Za-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return name === '' ? 'repository' : name;
}

export interface ReportPathInput {
  /** `--output` as given, if any. */
  readonly output?: string;
  /** Whether `output` names an existing folder. */
  readonly outputIsDir: boolean;
  readonly cwd: string;
  readonly repoRoot: string;
}

/** The absolute report file path: `--output` itself, `<folder>/<repo-name>-lcc.html`, or the cwd default. */
export function resolveReportPath({ output, outputIsDir, cwd, repoRoot }: ReportPathInput): string {
  const fileName = `${repoName(repoRoot)}-lcc.html`;
  if (output === undefined) return join(resolve(cwd), fileName);
  const target = resolve(cwd, output);
  return outputIsDir ? join(target, fileName) : target;
}
