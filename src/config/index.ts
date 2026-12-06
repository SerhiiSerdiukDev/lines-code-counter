// config — run options, default noise ignore list, configuration file, alias list.
// Plain functions and types; imports only src/shared. Wired in src/cli/main.ts.
export { buildAliasLookup, checkAliasConflicts } from './aliases.js';
export type { AliasLookup, AliasPerson } from './aliases.js';
export { parseConfigFile } from './configFile.js';
export type { AliasEntry, ConfigFile } from './configFile.js';
export { DEFAULT_NOISE_PATTERNS, mergePatterns, validatePattern } from './ignorePatterns.js';
export type { PatternInEffect, PatternSource, PatternSources } from './ignorePatterns.js';
export { defaultJobs, repoName, resolveReportPath } from './options.js';
export type { ReportPathInput, RunOptions } from './options.js';
