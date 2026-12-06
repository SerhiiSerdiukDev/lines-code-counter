import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { parseCliArgs } from '../../../src/cli/args.js';
import { readConfigBytes } from '../../../src/cli/configBytes.js';
import { HELP_TEXT } from '../../../src/cli/help.js';
import { AppError } from '../../../src/shared/errors.js';

const CWD = '/home/test-user/reports';

function usage(argv: string[]): AppError {
  try {
    parseCliArgs(argv, CWD);
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected a USAGE error');
}

function run(argv: string[]) {
  const parsed = parseCliArgs(argv, CWD);
  if (parsed.kind !== 'run') throw new Error(`expected a run, got ${parsed.kind}`);
  return parsed.options;
}

describe('cli/args — parseCliArgs (cli.md §3)', () => {
  it('requires exactly one <repo> and resolves it against the cwd', () => {
    expect(run(['../code/web-app']).repoPath).toBe('/home/test-user/code/web-app');
    expect(run(['/abs/repo']).repoPath).toBe('/abs/repo');
  });

  it('fills defaults: no output, no config, no patterns, jobs = CPU count, not verbose', () => {
    expect(run(['repo'])).toEqual({
      repoPath: `${CWD}/repo`,
      ignore: [],
      jobs: availableParallelism(),
      verbose: false,
    });
  });

  it('parses every option in long and short form', () => {
    const long = run(['--output', 'out.html', '--config', 'lcc.json', '--ignore', '*.snap', '--ignore', 'e2e/', '--jobs', '3', '--verbose', 'repo']);
    const short = run(['-o', 'out.html', '-c', 'lcc.json', '-i', '*.snap', '-i', 'e2e/', '-j', '3', '--verbose', 'repo']);
    const expected = {
      repoPath: `${CWD}/repo`,
      outputPath: `${CWD}/out.html`,
      configPath: `${CWD}/lcc.json`,
      ignore: ['*.snap', 'e2e/'],
      jobs: 3,
      verbose: true,
    };
    expect(long).toEqual(expected);
    expect(short).toEqual(expected);
  });

  it('keeps the last value of a single-value option', () => {
    expect(run(['-o', 'a.html', '-o', 'b.html', 'repo']).outputPath).toBe(`${CWD}/b.html`);
  });

  it('accepts a pattern starting with - only inline', () => {
    expect(run(['--ignore=-foo', 'repo']).ignore).toEqual(['-foo']);
    expect(usage(['--ignore', '-foo', 'repo']).code).toBe('USAGE');
  });

  it.each([[[]], [['a', 'b']]])('rejects %j positionals with USAGE', (argv) => {
    const err = usage(argv);
    expect(err.code).toBe('USAGE');
    expect(err.message).toMatch(/\. Usage: lcc \[options\] <repo>$/);
  });

  it.each(['0', '1.5', 'abc', '-1', '01', ''])('rejects --jobs %j with USAGE', (jobs) => {
    const err = usage([`--jobs=${jobs}`, 'repo']);
    expect(err.code).toBe('USAGE');
    expect(err.message).toMatch(/--jobs/);
    expect(err.message).toMatch(/\. Usage: lcc \[options\] <repo>$/);
  });

  it('rejects an unknown option and a missing value with USAGE', () => {
    expect(usage(['--nope', 'repo']).message).toMatch(/^.+\. Usage: lcc \[options\] <repo>$/);
    expect(usage(['repo', '--output']).code).toBe('USAGE');
  });

  it('--help returns help without validating the other options', () => {
    expect(parseCliArgs(['--help'], CWD)).toEqual({ kind: 'help' });
    expect(parseCliArgs(['-h', '--jobs=0'], CWD)).toEqual({ kind: 'help' });
    expect(parseCliArgs(['-h', 'a', 'b'], CWD)).toEqual({ kind: 'help' });
  });

  it('--version wins over --help', () => {
    expect(parseCliArgs(['--version'], CWD)).toEqual({ kind: 'version' });
    expect(parseCliArgs(['-v', '--help'], CWD)).toEqual({ kind: 'version' });
  });
});

describe('cli/help — HELP_TEXT (cli.md §10.4)', () => {
  it('matches the contract text', () => {
    expect(HELP_TEXT).toBe(
      [
        'Usage: lcc [options] <repo>',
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
      ].join('\n'),
    );
  });
});

describe('cli/configBytes — readConfigBytes (AC-22)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lcc-cfg-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  function failure(path: string): AppError {
    try {
      readConfigBytes(path);
    } catch (err) {
      if (err instanceof AppError) return err;
      throw err;
    }
    throw new Error('expected CONFIG_INVALID');
  }

  it('returns the file text', () => {
    const path = join(dir, 'ok.json');
    writeFileSync(path, '{"ignore":[]}');
    expect(readConfigBytes(path)).toBe('{"ignore":[]}');
  });

  it('names a missing file as not found', () => {
    const path = join(dir, 'missing.json');
    const err = failure(path);
    expect(err.code).toBe('CONFIG_INVALID');
    expect(err.message).toBe(`configuration file ${JSON.stringify(path)}: not found`);
  });

  it('names a folder as cannot be read with the OS reason', () => {
    const path = join(dir, 'a-folder');
    mkdirSync(path);
    const err = failure(path);
    expect(err.code).toBe('CONFIG_INVALID');
    expect(err.message).toMatch(new RegExp(`^configuration file ${JSON.stringify(path)}: cannot be read \\(EISDIR`));
  });
});
