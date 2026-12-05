/**
 * The team lead's JSON configuration file (contracts/cli.md §4.1, ADR-0007): parse the text the
 * CLI read and shape-check it. Pattern validity is checked separately (ignorePatterns.ts).
 */
import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';

export interface AliasEntry {
  /** Trimmed, non-empty display name. */
  readonly name: string;
  /** At least one address; the first is the one the report shows. */
  readonly emails: readonly string[];
}

export interface ConfigFile {
  readonly ignore: readonly string[];
  readonly aliases: readonly AliasEntry[];
}

const ROOT_KEYS = new Set(['ignore', 'aliases']);
const ALIAS_KEYS = new Set(['name', 'emails']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmailAddress(value: unknown): value is string {
  return typeof value === 'string' && value.includes('@') && !/\s/.test(value);
}

/** Parses and shape-validates the configuration file text. Throws CONFIG_INVALID. */
export function parseConfigFile(path: string, text: string): ConfigFile {
  const invalid = (problem: string): AppError =>
    new AppError('CONFIG_INVALID', `configuration file ${quoteForTerminal(path)}: ${problem}`);
  const unknownKey = (key: string): string => `unknown key ${quoteForTerminal(key)}`;

  let data: unknown;
  try {
    data = JSON.parse(text.startsWith('﻿') ? text.slice(1) : text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw invalid(`is not valid JSON (${reason})`);
  }

  if (!isPlainObject(data)) throw invalid('(root): expected an object');
  for (const key of Object.keys(data)) if (!ROOT_KEYS.has(key)) throw invalid(unknownKey(key));

  const ignore: string[] = [];
  if (data.ignore !== undefined) {
    if (!Array.isArray(data.ignore)) throw invalid('ignore: expected a list of strings');
    data.ignore.forEach((pattern: unknown, i) => {
      if (typeof pattern !== 'string') throw invalid(`ignore[${i}]: expected a string`);
      ignore.push(pattern);
    });
  }

  const aliases: AliasEntry[] = [];
  if (data.aliases !== undefined) {
    if (!Array.isArray(data.aliases)) throw invalid('aliases: expected a list of objects');
    data.aliases.forEach((entry: unknown, i) => {
      const at = `aliases[${i}]`;
      if (!isPlainObject(entry)) throw invalid(`${at}: expected an object with "name" and "emails"`);
      for (const key of Object.keys(entry)) if (!ALIAS_KEYS.has(key)) throw invalid(`${at}: ${unknownKey(key)}`);
      const { name, emails } = entry;
      if (typeof name !== 'string' || name.trim() === '') throw invalid(`${at}.name: expected a non-empty name`);
      if (!Array.isArray(emails) || emails.length === 0) {
        throw invalid(`${at}.emails: expected a non-empty list of email addresses`);
      }
      emails.forEach((email: unknown, j) => {
        if (!isEmailAddress(email)) {
          throw invalid(`${at}.emails[${j}]: expected an email address containing "@" and no whitespace`);
        }
      });
      aliases.push({ name: name.trim(), emails: emails as string[] });
    });
  }

  return { ignore, aliases };
}
