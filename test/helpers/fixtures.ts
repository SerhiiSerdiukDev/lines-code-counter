import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { createTempRepo, type Author, type TempRepo } from './tempRepo.js';

export const TEST_USER: Author = { name: 'Test User', email: 'a@example.test' };
export const TEST_USER_OLD: Author = { name: 'T. User', email: 'a-old@example.test' };
export const OTHER_USER: Author = { name: 'Other User', email: 'b@example.test' };
export const OTHER_ALIAS: Author = { name: 'O. User (laptop)', email: 'c@example.test' };
export const SHARED: Author = { name: 'Shared Box', email: 'd@example.test' };

/** File names that start with a newline and with U+FEFF (review G-01). */
export const NEWLINE_NAME = 'src/\nnl.ts';
export const BOM_NAME = '\ufeffbom.ts';

/** The alias list the fidelity runs pass with --config. Its name is used by no commit (review G-13). */
export const ALIAS_NAME = 'Other Person (alias)';
export const FIDELITY_CONFIG = {
  aliases: [{ name: ALIAS_NAME, emails: ['b@example.test', 'c@example.test', 'd@example.test'] }],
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
 * change, a rename, a delete-and-re-add, a revert, side-branch edits, noise files, a binary file
 * that becomes text, a symlink that becomes a binary file, names starting with a newline or a
 * byte-order mark that change later, a committed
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
  // A binary file that later becomes text, and a symlink that later becomes a binary file (F-01).
  commit(repo, TEST_USER, '2023-08-10T09:00:00Z', 'binary blob and a symlink', { 'src/blob.ts': 'x\u0000y\n' });
  symlinkSync('a.ts', join(repo.dir, 'src/link.ts'));
  gitAs(repo, TEST_USER, '2023-08-11T09:00:00Z', ['add', '-A']);
  gitAs(repo, TEST_USER, '2023-08-11T09:00:00Z', ['commit', '--quiet', '-m', 'symlink']);
  unlinkSync(join(repo.dir, 'src/link.ts'));
  commit(repo, TEST_USER, '2023-09-04T09:00:00Z', 'blob becomes text, symlink becomes binary', {
    'src/blob.ts': lines('now', 'text'),
    'src/link.ts': 'bin\u0000data\n',
  });

  commit(repo, OTHER_ALIAS, '2023-10-01T09:00:00Z', 're-add util', { 'src/util.ts': lines('u1', 'U2 again', 'u3') });
  // Names starting with a newline and with a byte-order mark, edited at a later point (review G-01).
  commit(repo, TEST_USER, '2023-10-15T09:00:00Z', 'odd names', {
    [NEWLINE_NAME]: lines('n1', 'n2', 'n3'),
    [BOM_NAME]: lines('m1', 'm2', 'm3'),
  });

  // Revert an earlier commit.
  gitAs(repo, TEST_USER, '2023-12-05T09:00:00Z', ['revert', '--no-edit', reverted]);

  // Committed mailmap: the old address and the shared box belong to Test User.
  commit(repo, TEST_USER, '2024-01-10T09:00:00Z', 'mailmap', {
    '.mailmap': lines('Test User <a@example.test> <a-old@example.test>', 'Test User <a@example.test> <d@example.test>'),
    'dist/bundle.js': lines('noise', 'noise'),
  });
  commit(repo, OTHER_USER, '2024-01-20T09:00:00Z', 'other edits the odd names', {
    [NEWLINE_NAME]: lines('n1', 'n2', 'n3', 'n4 other', 'n5 other'),
    [BOM_NAME]: lines('m1', 'm2', 'm3', 'm4 other', 'm5 other'),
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
  // git's default personal attributes file, read when XDG_CONFIG_HOME points here (review F-09).
  mkdirSync(join(dir, 'git'), { recursive: true });
  writeFileSync(join(dir, 'git', 'attributes'), '*.ts binary\n*.md binary\n');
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

/** Hostile values for the injection fixture (AC-16b). git keeps no < or > in an author name and
 * no > in an address, so the identity carries what survives; full markup arrives through paths. */
export const INJECTION = {
  name: `Evil & "Co" 'x' >gt\u2028end`,
  email: 'evil<img src=x onerror=window.pwned=3@example.test',
  message: '</script><script>window.pwned=4</script>',
  rootTail: 'x</script><script>window.pwned=1</script>',
  ext: '.<img src=x onerror=alert(2)>',
} as const;

/**
 * A repository whose one commit carries the hostile identity and message (written as a raw commit
 * object), with a hostile file extension, cloned to `<work>/<INJECTION.rootTail>`. Returns the
 * clone's root; `origin` is removed with `work`'s caller through the returned cleanup.
 */
export function buildInjectionClone(work: string): { root: string; cleanup: () => void } {
  const origin = createTempRepo();
  writeFileSync(join(origin.dir, 'a.ts'), 'x\ny\n');
  writeFileSync(join(origin.dir, `b${INJECTION.ext}`), 'z\n');
  origin.git(['add', '-A']);
  const tree = origin.git(['write-tree']);
  const body = `tree ${tree}\nauthor ${INJECTION.name} <${INJECTION.email}> 1704844800 +0000\ncommitter Test User <tu@example.test> 1704844800 +0000\n\n${INJECTION.message}\n`;
  const sha = execFileSync('git', ['hash-object', '-t', 'commit', '-w', '--literally', '--stdin'], {
    cwd: origin.dir,
    input: body,
    encoding: 'utf8',
  }).trim();
  origin.git(['update-ref', 'refs/heads/main', sha]);
  const root = join(work, INJECTION.rootTail);
  execFileSync('git', ['clone', '--quiet', origin.dir, root], {
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  });
  return { root, cleanup: () => origin.cleanup() };
}

/**
 * Twelve authors and three file types from 2022-03 to 2024-05: a multi-year history whose last
 * year ends before December, with more than ten authors at HEAD (AC-08, AC-09b, AC-11, AC-12).
 */
export function buildManyAuthorsRepo(): TempRepo {
  const repo = createTempRepo();
  const exts = ['.ts', '.md', '.py'];
  for (let i = 0; i < 12; i += 1) {
    const month = 3 + i * 2; // 2022-03, 2022-05, … 2024-01
    const date = `${2022 + Math.floor((month - 1) / 12)}-${String(((month - 1) % 12) + 1).padStart(2, '0')}-10T09:00:00Z`;
    const author = { name: `Test User ${String(i + 1).padStart(2, '0')}`, email: `user${i + 1}@example.test` };
    const content = Array.from({ length: i + 2 }, (_, n) => `line ${n}`).join('\n');
    commit(repo, author, date, `user ${i + 1}`, { [`src/f${i + 1}${exts[i % 3] ?? '.ts'}`]: `${content}\n` });
  }
  commit(repo, { name: 'Test User 01', email: 'user1@example.test' }, '2024-05-20T09:00:00Z', 'last', { 'src/f1.ts': 'line 0\nline 1\nmay\n' });
  return repo;
}

/**
 * Source files beside every default noise category (AC-05): a lock file, build output, vendored
 * code, an image, a snapshot for a user pattern (AC-06) and a `.ts` file git judges binary.
 * Counted: src/app.ts (3 lines) and README.md (2 lines).
 */
export function buildNoiseRepo(): TempRepo {
  const repo = createTempRepo();
  commit(repo, TEST_USER, '2024-01-10T09:00:00Z', 'noise', {
    'src/app.ts': lines('a', 'b', 'c'),
    'README.md': lines('# r', 'text'),
    'yarn.lock': lines('lock', 'lock'),
    'dist/app.js': lines('built'),
    'vendor/lib.js': lines('vendored'),
    'logo.png': '\u0089PNG\r\n\u001a\n\u0000\u0000',
    'src/__snapshots__/app.snap': lines('snap', 'snap', 'snap'),
    'src/weird.ts': 'x\u0000y\n',
  });
  commit(repo, OTHER_USER, '2024-02-10T09:00:00Z', 'more noise', { 'dist/app.js': lines('built', 'again') });
  return repo;
}

/**
 * A repository whose HEAD holds `a.ts` (2 lines) and a file whose name is Latin-1 `caf\xe9.txt`,
 * not valid UTF-8 (review F-12). The name is written with `git mktree`, since many file systems
 * refuse such names on disk. Earlier, a valid `cafe.txt` exists so the history has two points.
 */
export function buildLatin1NameRepo(): TempRepo {
  const repo = createTempRepo();
  commit(repo, TEST_USER, '2024-01-10T09:00:00Z', 'one', { 'a.ts': lines('a', 'b'), 'cafe.txt': lines('ok') });
  const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: repo.dir, input: lines('x', 'y', 'z') }).toString().trim();
  const listing = execFileSync('git', ['ls-tree', '-z', 'HEAD'], { cwd: repo.dir });
  const entry = Buffer.concat([Buffer.from(`100644 blob ${blob}\t`), Buffer.from([0x63, 0x61, 0x66, 0xe9]), Buffer.from('.txt\0')]);
  const tree = execFileSync('git', ['mktree', '-z'], { cwd: repo.dir, input: Buffer.concat([listing, entry]) }).toString().trim();
  const sha = gitAs(repo, TEST_USER, '2024-02-10T09:00:00Z', ['commit-tree', tree, '-p', 'HEAD', '-m', 'latin-1 name']);
  repo.git(['update-ref', 'refs/heads/main', sha]);
  repo.git(['reset', '--quiet', '--mixed']);
  return repo;
}

/**
 * Two files whose names are not valid UTF-8 (and decode to the same lossy text) exist only in
 * 2024-02; HEAD (2024-03) has none (review H-05).
 */
export function buildPastLatin1NameRepo(): TempRepo {
  const repo = createTempRepo();
  commit(repo, TEST_USER, '2024-01-10T09:00:00Z', 'one', { 'a.ts': lines('a', 'b') });
  const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: repo.dir, input: lines('x', 'y', 'z') }).toString().trim();
  const listing = execFileSync('git', ['ls-tree', '-z', 'HEAD'], { cwd: repo.dir });
  const entry = (last: number): Buffer =>
    Buffer.concat([Buffer.from(`100644 blob ${blob}\t`), Buffer.from([0x63, 0x61, 0x66, last]), Buffer.from('.txt\0')]);
  const tree = execFileSync('git', ['mktree', '-z'], { cwd: repo.dir, input: Buffer.concat([listing, entry(0xe8), entry(0xe9)]) })
    .toString()
    .trim();
  const sha = gitAs(repo, TEST_USER, '2024-02-10T09:00:00Z', ['commit-tree', tree, '-p', 'HEAD', '-m', 'latin-1 names']);
  repo.git(['update-ref', 'refs/heads/main', sha]);
  repo.git(['reset', '--quiet', '--mixed']);
  const head = gitAs(repo, TEST_USER, '2024-03-10T09:00:00Z', ['commit-tree', `${sha}~1^{tree}`, '-p', sha, '-m', 'drop them']);
  repo.git(['update-ref', 'refs/heads/main', head]);
  repo.git(['reset', '--quiet', '--mixed']);
  return repo;
}

/** Two people named "Sam" with different addresses, and a real person named "Others" (review F-17). */
export function buildSameNameRepo(): TempRepo {
  const repo = createTempRepo();
  commit(repo, { name: 'Sam', email: 'sam.one@example.test' }, '2024-01-10T09:00:00Z', 'one', { 'a.ts': lines('a', 'b', 'c') });
  commit(repo, { name: 'Sam', email: 'sam.two@example.test' }, '2024-02-10T09:00:00Z', 'two', { 'b.ts': lines('a', 'b') });
  commit(repo, { name: 'Others', email: 'others@example.test' }, '2024-03-10T09:00:00Z', 'three', { 'c.ts': lines('a') });
  return repo;
}

/** Only an image and build output: no counted line at any point (review F-18). */
export function buildNothingCountedRepo(): TempRepo {
  const repo = createTempRepo();
  commit(repo, TEST_USER, '2024-01-10T09:00:00Z', 'assets', { 'logo.png': '\u0089PNG\r\n\u001a\n\u0000', 'dist/app.js': lines('built') });
  return repo;
}
