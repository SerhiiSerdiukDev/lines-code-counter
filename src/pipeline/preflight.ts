/** The fail-closed preflight (contracts/cli.md §7 rows 2–10; ADR-0005). First failure stops. */
import { basename, dirname, join, sep } from 'node:path';

import { buildAliasLookup, checkAliasConflicts, type AliasLookup } from '../config/aliases.js';
import { parseConfigFile, type ConfigFile } from '../config/configFile.js';
import { mergePatterns, type PatternInEffect } from '../config/ignorePatterns.js';
import { resolveReportPath, type RunOptions } from '../config/options.js';
import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';
import type { GitPort, OutputPort, RepoInfo } from './ports.js';

export interface PreflightResult {
  readonly config?: ConfigFile;
  readonly patterns: readonly PatternInEffect[];
  readonly aliases: AliasLookup;
  readonly repo: RepoInfo;
  /** Absolute report path, its folder resolved through symlinks. */
  readonly reportPath: string;
}

/** True when `path` is `base` or below it, by whole path segments. */
function isInside(path: string, base: string): boolean {
  return path === base || path.startsWith(base.endsWith(sep) ? base : base + sep);
}

/**
 * `configText` is the `--config` file's text the CLI already read (row 2's read half), or
 * undefined when no `--config` was given.
 */
export async function preflight(
  options: RunOptions,
  configText: string | undefined,
  ports: { readonly git: GitPort; readonly output: OutputPort },
  cwd: string,
): Promise<PreflightResult> {
  const { git, output } = ports;

  // 2. configuration file
  let config: ConfigFile | undefined;
  if (options.configPath !== undefined) {
    if (configText === undefined) throw new Error('preflight: --config given but its text was not read');
    config = parseConfigFile(options.configPath, configText);
  }
  // 3. ignore patterns (configuration file first, then the command line)
  const patterns = mergePatterns({
    ...(config && options.configPath !== undefined && { config: { path: options.configPath, patterns: config.ignore } }),
    cli: options.ignore,
  });
  // 4. alias list
  const aliasEntries = config?.aliases ?? [];
  if (options.configPath !== undefined) checkAliasConflicts(options.configPath, aliasEntries);
  const aliases = buildAliasLookup(aliasEntries);

  // 5–6. git reachable and new enough
  await git.probeVersion();
  // 7–8. analysable, complete clone
  const repo = await git.probeRepository(options.repoPath);

  // 9. report path outside the working tree and the git directories
  const outputIsDir = options.outputPath !== undefined && (await output.isDirectory(options.outputPath));
  const reportPath = resolveReportPath({
    ...(options.outputPath !== undefined && { output: options.outputPath }),
    outputIsDir,
    cwd,
    repoRoot: repo.root,
  });
  const folder = dirname(reportPath);
  const realFolder = (await output.realpath(folder)) ?? folder;
  const realReportPath = join(realFolder, basename(reportPath));
  // git reports real paths. A linked working copy's main checkout (beside its common `.git`)
  // belongs to the analysed repository too.
  const bases = [repo.root, repo.gitDir, repo.commonDir];
  if (basename(repo.commonDir) === '.git') bases.push(dirname(repo.commonDir));
  if (bases.some((b) => isInside(realReportPath, b) || isInside(reportPath, b))) {
    throw new AppError(
      'OUTPUT_INSIDE_REPO',
      `${quoteForTerminal(reportPath)} is inside the analysed repository ${quoteForTerminal(repo.root)}; ` +
        'lcc never writes into it. Choose a location outside it with --output',
    );
  }

  // 10. report folder exists and is writable
  const reason = await output.probeWritable(realFolder);
  if (reason !== undefined) {
    throw new AppError('PERMISSION_DENIED', `cannot write ${quoteForTerminal(folder)}: ${reason}`);
  }

  return { ...(config !== undefined && { config }), patterns, aliases, repo, reportPath: realReportPath };
}
