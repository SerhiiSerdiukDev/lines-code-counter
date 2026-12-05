import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { createTempRepo, type Author, type TempRepo } from './tempRepo.js';

export const TEST_USER: Author = { name: 'Test User', email: 'a@example.test' };
export const TEST_USER_OLD: Author = { name: 'T. User', email: 'a-old@example.test' };
export const OTHER_USER: Author = { name: 'Other User', email: 'b@example.test' };
export const OTHER_ALIAS: Author = { name: 'O. User (laptop)', email: 'c@example.test' };
export const SHARED: Author = { name: 'Shared Box', email: 'd@example.test' };

/** The alias list the fidelity runs pass with --config. */
export const FIDELITY_CONFIG = {
  aliases: [{ name: 'Other User', emails: ['b@example.test', 'c@example.test', 'd@example.test'] }],
};

/** Runs git in the repo as `author` at `date`, isolated from personal configuration. */
export function gitAs(repo: TempRepo, author: Author, date: string, args: readonly string[]): string {
  return execFileSync('git', [...args], {
    cwd: repo.dir,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: author.name,
      GIT_AUTHOR_EMAIL: author.email,
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_NAME: author.name,
      GIT_COMMITTER_EMAIL: author.email,
      GIT_COMMITTER_DATE: date,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
    },
  }).trim();
}

function write(repo: TempRepo, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(repo.dir, path)), { recursive: true });
    writeFileSync(join(repo.dir, path), content);
  }
}

function commit(repo: TempRepo, author: Author, date: string, message: string, files: Record<string, string>): string {
  write(repo, files);
  gitAs(repo, author, date, ['add', '-A']);
  gitAs(repo, author, date, ['commit', '--quiet', '-m', message]);
  return gitAs(repo, author, date, ['rev-parse', 'HEAD']);
}

const lines = (...xs: string[]): string => `${xs.join('\n')}\n`;

/**
 * A multi-year history (2022-11 … 2024-02, with gap months) holding merges with and without net
 * change, a rename, a delete-and-re-add, a revert, side-branch edits, noise files, a committed
 * .mailmap and authors merged by mailmap only, by alias list only, and overridden by the alias list.
 */
export function buildFidelityRepo(): TempRepo {
  const repo = createTempRepo();
  commit(repo, TEST_USER, '2022-11-10T09:00:00Z', 'start', {
    'src/a.ts': lines('a1', 'a2', 'a3', 'a4', 'a5'),
    'src/b.ts': lines('b1', 'b2', 'b3'),
    'README.md': lines('# fixture', '', 'text'),
    'package-lock.json': lines('{', '}'),
    'Makefile': lines('all:', '\techo ok'),
  });
  commit(repo, TEST_USER_OLD, '2023-01-15T09:00:00Z', 'old address edits a.ts', {
    'src/a.ts': lines('a1', 'A2 old', 'a3', 'A4 old', 'a5', 'a6 old'),
  });
  const reverted = commit(repo, TEST_USER_OLD, '2023-01-16T09:00:00Z', 'old address edits README', {
    'README.md': lines('# fixture', '', 'TEXT reworded', 'more'),
  });

  // Side branch with net changes, merged with --no-ff.
  gitAs(repo, OTHER_USER, '2023-02-01T09:00:00Z', ['switch', '--quiet', '-c', 'side']);
  commit(repo, OTHER_USER, '2023-02-02T09:00:00Z', 'side: new file and b edit', {
    'src/side.ts': lines('s1', 's2', 's3', 's4'),
    'src/b.ts': lines('b1', 'B2 other', 'b3'),
  });
  gitAs(repo, OTHER_USER, '2023-02-03T09:00:00Z', ['switch', '--quiet', 'main']);
  commit(repo, OTHER_ALIAS, '2023-02-20T09:00:00Z', 'main: c edits a.ts', {
    'src/a.ts': lines('a1', 'A2 old', 'a3 laptop', 'A4 old', 'a5', 'a6 old'),
  });
  gitAs(repo, OTHER_USER, '2023-03-05T09:00:00Z', ['merge', '--quiet', '--no-ff', '-m', 'merge side', 'side']);

  // Side branch with no net change (edit then revert), merged.
  gitAs(repo, SHARED, '2023-04-01T09:00:00Z', ['switch', '--quiet', '-c', 'noop']);
  commit(repo, SHARED, '2023-04-02T09:00:00Z', 'noop: touch c', { 'src/c.ts': lines('tmp') });
  gitAs(repo, SHARED, '2023-04-03T09:00:00Z', ['rm', '--quiet', 'src/c.ts']);
  gitAs(repo, SHARED, '2023-04-03T09:00:00Z', ['commit', '--quiet', '-m', 'noop: remove c']);
  gitAs(repo, SHARED, '2023-04-04T09:00:00Z', ['switch', '--quiet', 'main']);
  commit(repo, SHARED, '2023-05-01T09:00:00Z', 'shared box adds util', { 'src/util.ts': lines('u1', 'u2') });
  gitAs(repo, SHARED, '2023-05-10T09:00:00Z', ['merge', '--quiet', '--no-ff', '-m', 'merge noop', 'noop']);

  // Rename.
  gitAs(repo, OTHER_USER, '2023-06-12T09:00:00Z', ['mv', 'src/b.ts', 'src/lib-b.ts']);
  gitAs(repo, OTHER_USER, '2023-06-12T09:00:00Z', ['commit', '--quiet', '-m', 'rename b']);

  // Delete and re-add.
  gitAs(repo, OTHER_ALIAS, '2023-08-01T09:00:00Z', ['rm', '--quiet', 'src/util.ts']);
  gitAs(repo, OTHER_ALIAS, '2023-08-01T09:00:00Z', ['commit', '--quiet', '-m', 'delete util']);
  commit(repo, OTHER_ALIAS, '2023-10-01T09:00:00Z', 're-add util', { 'src/util.ts': lines('u1', 'U2 again', 'u3') });

  // Revert an earlier commit.
  gitAs(repo, TEST_USER, '2023-12-05T09:00:00Z', ['revert', '--no-edit', reverted]);

  // Committed mailmap: the old address and the shared box belong to Test User.
  commit(repo, TEST_USER, '2024-01-10T09:00:00Z', 'mailmap', {
    '.mailmap': lines('Test User <a@example.test> <a-old@example.test>', 'Test User <a@example.test> <d@example.test>'),
    'dist/bundle.js': lines('noise', 'noise'),
  });
  commit(repo, OTHER_USER, '2024-02-14T09:00:00Z', 'b edits renamed file', {
    'src/lib-b.ts': lines('b1', 'B2 other', 'b3', 'b4 feb'),
  });
  return repo;
}

/** A hostile personal git configuration: must not change any figure. */
export function writeHostileConfig(dir: string): string {
  mkdirSync(dir, { recursive: true });
  const ignoreRevs = join(dir, 'ignore-revs');
  writeFileSync(ignoreRevs, '');
  const mailmap = join(dir, 'hostile.mailmap');
  writeFileSync(mailmap, 'Hijacked <hijack@example.test> <b@example.test>\nHijacked <hijack@example.test> <a@example.test>\n');
  const attributes = join(dir, 'hostile.gitattributes');
  writeFileSync(attributes, '*.ts binary\n*.md -diff\n');
  const path = join(dir, 'hostile.gitconfig');
  writeFileSync(
    path,
    [
      '[blame]',
      `\tignoreRevsFile = ${ignoreRevs}`,
      '\tmarkIgnoredLines = true',
      '[diff]',
      '\trenames = copies',
      '[core]',
      '\tignoreCase = true',
      '\tautocrlf = true',
      `\tattributesFile = ${attributes}`,
      '[mailmap]',
      `\tfile = ${mailmap}`,
      '',
    ].join('\n'),
  );
  return path;
}

export function removeDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}
