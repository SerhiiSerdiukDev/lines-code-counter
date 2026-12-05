import { describe, expect, it } from 'vitest';

import { parseConfigFile } from '../../../src/config/configFile.js';
import { AppError } from '../../../src/shared/errors.js';

const PATH = '/home/test-user/lcc.json';

function failure(text: string): AppError {
  try {
    parseConfigFile(PATH, text);
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected parseConfigFile to throw');
}

function expectInvalid(text: string, problem: string | RegExp): void {
  const err = failure(text);
  expect(err.code).toBe('CONFIG_INVALID');
  const prefix = `configuration file "${PATH}": `;
  expect(err.message.startsWith(prefix)).toBe(true);
  const rest = err.message.slice(prefix.length);
  if (typeof problem === 'string') expect(rest).toBe(problem);
  else expect(rest).toMatch(problem);
}

describe('config/configFile — parseConfigFile (cli.md §4.1, AC-22)', () => {
  it('accepts {} as no patterns and no aliases', () => {
    expect(parseConfigFile(PATH, '{}')).toEqual({ ignore: [], aliases: [] });
  });

  it('parses the documented example', () => {
    const text = JSON.stringify({
      ignore: ['*.snap', 'fixtures/'],
      aliases: [{ name: 'Test User', emails: ['test.user@example.test', 'tu@old-domain.example.test'] }],
    });
    expect(parseConfigFile(PATH, text)).toEqual({
      ignore: ['*.snap', 'fixtures/'],
      aliases: [{ name: 'Test User', emails: ['test.user@example.test', 'tu@old-domain.example.test'] }],
    });
  });

  it('ignores a leading byte-order mark', () => {
    expect(parseConfigFile(PATH, '﻿{"ignore":["*.snap"]}')).toEqual({ ignore: ['*.snap'], aliases: [] });
  });

  it('trims the alias name', () => {
    const cfg = parseConfigFile(PATH, '{"aliases":[{"name":"  Test User ","emails":["a@example.test"]}]}');
    expect(cfg.aliases[0]?.name).toBe('Test User');
  });

  it('rejects comments as not valid JSON with the parser message', () => {
    expectInvalid('{ // comment\n}', /^is not valid JSON \(.+\)$/);
  });

  it('rejects trailing commas as not valid JSON', () => {
    expectInvalid('{"ignore":["a",]}', /^is not valid JSON \(.+\)$/);
  });

  it('rejects a non-object root', () => {
    expectInvalid('[]', '(root): expected an object');
    expectInvalid('null', '(root): expected an object');
  });

  it('names an unknown root key', () => {
    expectInvalid('{"aliasses":[]}', 'unknown key "aliasses"');
  });

  it('rejects an ignore value that is not a list of strings', () => {
    expectInvalid('{"ignore":"*.snap"}', 'ignore: expected a list of strings');
    expectInvalid('{"ignore":["ok", 3]}', 'ignore[1]: expected a string');
  });

  it('rejects aliases that are not a list of objects', () => {
    expectInvalid('{"aliases":{}}', 'aliases: expected a list of objects');
    expectInvalid('{"aliases":["x"]}', 'aliases[0]: expected an object with "name" and "emails"');
  });

  it('requires a non-empty name', () => {
    expectInvalid('{"aliases":[{"emails":["a@example.test"]}]}', 'aliases[0].name: expected a non-empty name');
    expectInvalid('{"aliases":[{"name":"   ","emails":["a@example.test"]}]}', 'aliases[0].name: expected a non-empty name');
  });

  it('requires a non-empty list of email addresses', () => {
    const ok = '{"name":"Test User","emails":["a@example.test"]}';
    expectInvalid(
      `{"aliases":[${ok},${ok},{"name":"Other User","emails":[]}]}`,
      'aliases[2].emails: expected a non-empty list of email addresses',
    );
    expectInvalid('{"aliases":[{"name":"Test User"}]}', 'aliases[0].emails: expected a non-empty list of email addresses');
  });

  it('rejects an address with whitespace or without @', () => {
    expectInvalid(
      '{"aliases":[{"name":"Test User","emails":["a@example.test","b example.test"]}]}',
      'aliases[0].emails[1]: expected an email address containing "@" and no whitespace',
    );
    expectInvalid(
      '{"aliases":[{"name":"Test User","emails":["no-at-sign"]}]}',
      'aliases[0].emails[0]: expected an email address containing "@" and no whitespace',
    );
    expectInvalid(
      '{"aliases":[{"name":"Test User","emails":[""]}]}',
      'aliases[0].emails[0]: expected an email address containing "@" and no whitespace',
    );
  });

  it('names an unknown key inside an alias entry', () => {
    expectInvalid('{"aliases":[{"name":"Test User","emails":["a@example.test"],"nick":"t"}]}', 'aliases[0]: unknown key "nick"');
  });

  it('quotes a hostile path and key so the terminal is safe', () => {
    let err: AppError | undefined;
    try {
      parseConfigFile('/tmp/\u001b[31m.json', '{"\\u001b[2J":1}');
    } catch (e) {
      err = e as AppError;
    }
    expect(err?.message).toBe('configuration file "/tmp/\\u001b[31m.json": unknown key "\\u001b[2J"');
  });
});
