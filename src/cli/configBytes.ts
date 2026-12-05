/** Reads the `--config` file's text for config/configFile.ts to parse (AC-22). */
import { readFileSync } from 'node:fs';

import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';

/** Returns the file's UTF-8 text, or throws CONFIG_INVALID `not found` / `cannot be read (<os reason>)`. */
export function readConfigBytes(path: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    const problem =
      code === 'ENOENT' ? 'not found' : `cannot be read (${err instanceof Error ? err.message : String(err)})`;
    throw new AppError('CONFIG_INVALID', `configuration file ${quoteForTerminal(path)}: ${problem}`);
  }
}
