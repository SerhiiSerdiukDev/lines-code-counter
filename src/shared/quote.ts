/** DEL, C1 controls and the Unicode line/paragraph separators, which JSON.stringify leaves raw. */
const RAW_AFTER_JSON = new RegExp('[\\u007f-\\u009f\\u2028\\u2029]', 'g');

/**
 * Quotes an untrusted value (a path, pattern, address or name from the repository or the
 * configuration file) for a terminal message: a JSON string literal with every control
 * character escaped, so it cannot inject terminal escape sequences (contracts/cli.md §5).
 */
export function quoteForTerminal(value: string): string {
  return JSON.stringify(value).replace(
    RAW_AFTER_JSON,
    (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}
