import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { binaryPaths, createShadowGitDir, type ShadowGitDir } from '../../../src/git/binary.js';
import { blameCounts } from '../../../src/git/blame.js';
import { lfsPointers } from '../../../src/git/lfs.js';
import { createEmptyWorkTree, removeEmptyWorkTree } from '../../../src/git/tempDir.js';
import { listTree } from '../../../src/git/tree.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const ada = { name: 'Test User', email: 'tu@example.test' };
const bob = { name: 'Other User', email: 'other@example.test' };
const LFS = 'version https://git-lfs.github.com/spec/v1\noid sha256:4d7a214614ab2935c943f9e0ff69d22eadbb8f32b1258daaa5e2ca24d17e2393\nsize 12345\n';

/** Plain `git blame` of a file at a commit, counted per commit, with a clean environment. */
function plainBlame(dir: string, sha: string, path: string): Map<string, number> {
  const out = execFileSync('git', ['blame', '-l', '-s', '--root', sha, '--', path], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
  });
  const counts = new Map<string, number>();
  for (const line of out.split('\n')) {
    if (line === '') continue;
    const s = line.split(' ')[0]?.replace(/^\^/, '') ?? '';
    counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  return counts;
}

describe('git/tree, binary, lfs, blame', () => {
  let repo: TempRepo;
  let empty: string;
  let shadow: ShadowGitDir;
  const sha: Record<string, string> = {};

  beforeAll(async () => {
    repo = createTempRepo();
    mkdirSync(join(repo.dir, 'dir with space'));
    sha.c1 = repo.commit(
      {
        'a.ts': 'one\ntwo\n\nfour\n',
        'notes.txt': 'plain text\n',
        'dir with space/b "q".md': 'b\n',
        'empty.txt': '',
        'raw.dat': 'abc\u0000def\u0000',
        'big.psd': LFS,
      },
      { author: ada, date: '2024-01-10T10:00:00Z', message: 'c1' },
    );
    repo.git(['update-index', '--add', '--cacheinfo', `160000,${sha.c1},sub`]);
    repo.git(['commit', '--quiet', '-m', 'submodule entry']);
    repo.git(['config', 'core.symlinks', 'true']);
    sha.c2 = repo.commit({ 'a.ts': 'one\nTWO by bob\n\nfour\nfive\n' }, { author: bob, date: '2024-02-10T10:00:00Z', message: 'c2' });
    // A dirty .gitattributes that would make *.txt and *.ts binary — must not count (AC-21).
    writeFileSync(join(repo.dir, '.gitattributes'), '*.txt binary\n*.ts binary\n');
    empty = createEmptyWorkTree();
    shadow = await createShadowGitDir(repo.dir, join(repo.dir, '.git'), empty);
  });

  afterAll(() => {
    removeEmptyWorkTree(empty);
    repo.cleanup();
  });

  it('lists every tree entry with mode and blob, paths verbatim', async () => {
    const entries = await listTree(repo.dir, sha.c2 ?? '');
    const byPath = new Map(entries.map((e) => [e.path, e]));
    expect([...byPath.keys()].sort()).toEqual(['a.ts', 'big.psd', 'dir with space/b "q".md', 'empty.txt', 'notes.txt', 'raw.dat', 'sub']);
    expect(byPath.get('sub')?.mode).toBe('160000');
    expect(byPath.get('a.ts')?.mode).toBe('100644');
    expect(byPath.get('a.ts')?.blobSha).toMatch(/^[0-9a-f]{40,64}$/);
  });

  it('reports git-binary files with no pattern involved, ignoring a dirty .gitattributes (AC-05, AC-21)', async () => {
    const first = await binaryPaths(repo.dir, sha.c1 ?? '', undefined, shadow);
    expect([...first]).toEqual(['raw.dat']);
    const changed = await binaryPaths(repo.dir, sha.c2 ?? '', ['a.ts'], shadow);
    expect(changed.size).toBe(0);
    expect((await binaryPaths(repo.dir, sha.c2 ?? '', [], shadow)).size).toBe(0);
  });

  it('honours a committed .gitattributes at the pinned commit', async () => {
    const c3 = repo.commit({ '.gitattributes': 'notes.txt binary\n', 'notes.txt': 'plain text 2\n' }, { author: ada, date: '2024-03-01T00:00:00Z', message: 'attrs' });
    expect([...(await binaryPaths(repo.dir, c3, ['notes.txt', '.gitattributes'], shadow))]).toEqual(['notes.txt']);
    writeFileSync(join(repo.dir, '.gitattributes'), '*.txt binary\n*.ts binary\n');
  });

  it('judges a file on its own content: binary turned text is text, literal pathspecs only (F-01)', async () => {
    const c4 = repo.commit({ 'raw.dat': 'now text\n', 'odd[*].dat': 'a\u0000b' }, { author: ada, date: '2024-03-02T00:00:00Z', message: 'raw is text' });
    expect([...(await binaryPaths(repo.dir, c4, ['raw.dat', 'odd[*].dat'], shadow))]).toEqual(['odd[*].dat']);
    expect((await binaryPaths(repo.dir, c4, ['odd*'], shadow)).size).toBe(0);
  });

  it('finds LFS pointers by probing small blobs only', async () => {
    const entries = await listTree(repo.dir, sha.c2 ?? '');
    expect([...(await lfsPointers(repo.dir, entries))]).toEqual(['big.psd']);
  });

  it('counts surviving lines per commit exactly like plain git blame', async () => {
    const counts = await blameCounts(repo.dir, sha.c2 ?? '', 'a.ts');
    expect(counts).toEqual(new Map([[sha.c1, 3], [sha.c2, 2]]));
    expect(counts).toEqual(plainBlame(repo.dir, sha.c2 ?? '', 'a.ts'));
  });

  it('blames a path with spaces and quotes, and an empty file as zero lines', async () => {
    expect(await blameCounts(repo.dir, sha.c2 ?? '', 'dir with space/b "q".md')).toEqual(new Map([[sha.c1, 1]]));
    expect((await blameCounts(repo.dir, sha.c2 ?? '', 'empty.txt')).size).toBe(0);
  });
});
