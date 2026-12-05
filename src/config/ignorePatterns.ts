/**
 * Ignore patterns (contracts/cli.md §3, §4.3; ADR-0004): the default noise list, the validity
 * rules, and the merge of all three sources with their origin. Matching happens in analysis.
 */
import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';

/** Default noise exclusions (AC-05). Binary files are also excluded by git's own judgement. */
export const DEFAULT_NOISE_PATTERNS: readonly string[] = [
  // lock files
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  '*.lock',
  '*.lockb',
  // generated code
  '*.min.js',
  '*.min.css',
  '*.map',
  '*.generated.*',
  '__generated__/',
  // build output
  'dist/',
  'build/',
  'out/',
  'coverage/',
  '.next/',
  // vendored code
  'vendor/',
  'node_modules/',
  'third_party/',
  'bower_components/',
  // binaries
  '*.exe',
  '*.dll',
  '*.so',
  '*.dylib',
  '*.a',
  '*.o',
  '*.class',
  '*.jar',
  '*.zip',
  '*.gz',
  '*.tar',
  '*.7z',
  '*.pdf',
  '*.woff',
  '*.woff2',
  '*.ttf',
  '*.otf',
  '*.eot',
  // images
  '*.png',
  '*.jpg',
  '*.jpeg',
  '*.gif',
  '*.bmp',
  '*.ico',
  '*.svg',
  '*.webp',
  '*.avif',
];

export type PatternSource = 'default' | 'config' | 'cli';

export interface PatternInEffect {
  readonly pattern: string;
  readonly source: PatternSource;
}

function brokenRule(pattern: string): string | undefined {
  if (pattern.trim() === '') return 'it is empty';
  if (pattern.startsWith('!')) return 're-including files with a leading ! is not supported';
  if (/[\0\r\n]/.test(pattern)) return 'it contains a NUL character or a line break';
  const trailingBackslashes = /\\*$/.exec(pattern)?.[0].length ?? 0;
  if (trailingBackslashes % 2 === 1) return 'it ends with an unescaped backslash';
  return undefined;
}

/**
 * Throws IGNORE_PATTERN_INVALID when `pattern` breaks a §4.3 rule. `source` is the human
 * description: `the command line` or `"<config path>" ignore[<i>]`.
 */
export function validatePattern(pattern: string, source: string): void {
  const rule = brokenRule(pattern);
  if (rule !== undefined) {
    throw new AppError(
      'IGNORE_PATTERN_INVALID',
      `ignore pattern ${quoteForTerminal(pattern)} from ${source} is not accepted: ${rule}`,
    );
  }
}

export interface PatternSources {
  readonly config?: { readonly path: string; readonly patterns: readonly string[] };
  readonly cli: readonly string[];
}

/**
 * Validates configuration-file patterns, then command-line ones (cli.md §7 row 3), and returns
 * every pattern in effect in matcher order: default → config → cli.
 */
export function mergePatterns(sources: PatternSources): PatternInEffect[] {
  const { config, cli } = sources;
  config?.patterns.forEach((p, i) => {
    validatePattern(p, `${quoteForTerminal(config.path)} ignore[${i}]`);
  });
  for (const p of cli) validatePattern(p, 'the command line');
  return [
    ...DEFAULT_NOISE_PATTERNS.map((pattern) => ({ pattern, source: 'default' as const })),
    ...(config?.patterns ?? []).map((pattern) => ({ pattern, source: 'config' as const })),
    ...cli.map((pattern) => ({ pattern, source: 'cli' as const })),
  ];
}
