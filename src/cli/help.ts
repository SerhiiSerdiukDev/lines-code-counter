/** The `--help` text (contracts/cli.md §10.4). */
export const USAGE_LINE = 'Usage: lcc [options] <repo>';

export const HELP_TEXT = [
  USAGE_LINE,
  '',
  'Writes one offline HTML report of how the surviving lines in <repo> divide by',
  'file type and by author, now and month by month along its history.',
  '',
  'Options:',
  '  -o, --output <path>     report file, or a folder to write <repo-name>-lcc.html into',
  '                          (default: ./<repo-name>-lcc.html; never inside <repo>)',
  '  -c, --config <path>     JSON configuration file with "ignore" and "aliases"',
  '  -i, --ignore <pattern>  extra ignore pattern (repeatable; "!" is not supported)',
  '  -j, --jobs <n>          concurrent git blame processes (default: CPU count)',
  '      --verbose           phase timings, and stacks for internal errors',
  '  -h, --help              show this help',
  '  -v, --version           show the version',
  '',
  "Per-author figures describe the codebase's composition, not anyone's productivity.",
].join('\n');
