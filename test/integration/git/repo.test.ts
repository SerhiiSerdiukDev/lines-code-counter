import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { probeRepository } from '../../../src/git/repo.js';
import { AppError } from '../../../src/shared/errors.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const git = (cwd: string, args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8', stdio: 'pipe' });
const q = (s: string) => JSON.stringify(s);

async function rejection(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected an AppError');
}

describe('git/repo — probeRepository', () => {
  let repo: TempRepo;
  let scratch: string;
  let headSha: string;
  const author = { name: 'Test User', email: 'tu@example.test' };

  beforeAll(() => {
    repo = createTempRepo();
    repo.commit({ 'a.txt': 'a\n' }, { author, date: '2024-01-15T12:00:00Z', message: 'one' });
    mkdirSync(join(repo.dir, 'sub'));
    headSha = repo.commit({ 'sub/b.txt': 'b\n' }, { author, date: '2024-02-15T12:00:00+02:00', message: 'two' });
    scratch = realpathSync(mkdtempSync(join(tmpdir(), 'lcc-probe-')));
  });
  afterAll(() => {
    repo.cleanup();
    rmSync(scratch, { recursive: true, force: true });
  });

  it('resolves a clone to its root, git dirs and HEAD (UTC date)', async () => {
    const root = realpathSync(repo.dir);
    const info = await probeRepository(repo.dir);
    expect(info).toEqual({
      root,
      gitDir: join(root, '.git'),
      commonDir: join(root, '.git'),
      headSha,
      headDateUtc: '2024-02-15T10:00:00Z',
    });
  });

  it('resolves a subfolder to the repository root (AC-17b)', async () => {
    expect((await probeRepository(join(repo.dir, 'sub'))).root).toBe(realpathSync(repo.dir));
  });

  it('resolves a linked working copy to its own top level, with the main common dir (AC-17b)', async () => {
    const wt = join(scratch, 'linked-wt');
    git(repo.dir, ['worktree', 'add', '--quiet', '--detach', wt]);
    const info = await probeRepository(wt);
    expect(info.root).toBe(wt);
    expect(info.commonDir).toBe(join(realpathSync(repo.dir), '.git'));
    expect(info.gitDir).not.toBe(info.commonDir);
    expect(info.headSha).toBe(headSha);
  });

  it('rejects a missing folder (AC-17)', async () => {
    const path = join(scratch, 'nope');
    const err = await rejection(probeRepository(path));
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message).toBe(`${q(path)} is not an analysable clone: the folder does not exist`);
  });

  it('rejects a folder outside any repository and a plain file (AC-17)', async () => {
    const plain = join(scratch, 'plain');
    mkdirSync(plain);
    const err = await rejection(probeRepository(plain));
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message).toBe(`${q(plain)} is not an analysable clone: it is not inside a git repository`);
    const file = join(scratch, 'file.txt');
    writeFileSync(file, 'x');
    expect((await rejection(probeRepository(file))).message).toBe(
      `${q(file)} is not an analysable clone: it is not inside a git repository`,
    );
  });

  it('rejects a bare repository (AC-17)', async () => {
    const bare = join(scratch, 'bare.git');
    git(scratch, ['init', '--quiet', '--bare', bare]);
    const err = await rejection(probeRepository(bare));
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message).toBe(`${q(bare)} is not an analysable clone: it is a bare repository with no checked-out files`);
  });

  it('rejects a repository with no commits (AC-17)', async () => {
    const empty = join(scratch, 'empty');
    git(scratch, ['init', '--quiet', empty]);
    const err = await rejection(probeRepository(empty));
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message).toBe(`${q(empty)} is not an analysable clone: the repository has no commits`);
  });

  it('says git could not read a HEAD whose commit object is missing, not "no commits" (review H-06)', async () => {
    const broken = join(scratch, 'missing-head-object');
    git(scratch, ['init', '--quiet', broken]);
    writeFileSync(join(broken, 'a.txt'), 'a\n');
    git(broken, ['add', 'a.txt']);
    git(broken, ['-c', 'user.name=T', '-c', 'user.email=t@example.test', 'commit', '--quiet', '-m', 'one']);
    const sha = git(broken, ['rev-parse', 'HEAD']).trim();
    rmSync(join(broken, '.git', 'objects', sha.slice(0, 2), sha.slice(2)));
    const err = await rejection(probeRepository(broken));
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message.startsWith(`${q(broken)} is not an analysable clone: git could not read it: `)).toBe(true);
    expect(err.message).not.toContain('no commits');
  });

  it('says "not inside a git repository" for a .git file pointing at a regular file, not permission denied (review H-08)', async () => {
    const odd = join(scratch, 'gitfile-to-file');
    mkdirSync(odd);
    writeFileSync(join(odd, 'notadir'), 'just a file\n', { mode: 0o644 });
    writeFileSync(join(odd, '.git'), 'gitdir: notadir\n');
    const err = await rejection(probeRepository(odd));
    expect(err.code).toBe('NOT_A_CLONE');
    expect(err.message).toMatch(/is not an analysable clone: /);
  });

  it('rejects a shallow clone with how to complete it (AC-18)', async () => {
    const shallow = join(scratch, 'shallow');
    git(scratch, ['clone', '--quiet', '--depth', '1', `file://${repo.dir}`, shallow]);
    const err = await rejection(probeRepository(shallow));
    expect(err.code).toBe('INCOMPLETE_CLONE');
    expect(err.message).toBe(
      `${q(shallow)} is a shallow clone; lcc needs the complete history and file contents locally. Complete it with "git fetch --unshallow", then run lcc again.`,
    );
  });

  it('rejects a partial clone with how to complete it (AC-18)', async () => {
    git(repo.dir, ['config', 'uploadpack.allowFilter', 'true']);
    const partial = join(scratch, 'partial');
    git(scratch, ['clone', '--quiet', '--filter=blob:none', `file://${repo.dir}`, partial]);
    const err = await rejection(probeRepository(partial));
    expect(err.code).toBe('INCOMPLETE_CLONE');
    expect(err.message).toBe(
      `${q(partial)} is a partial clone; lcc needs the complete history and file contents locally. Clone the repository again without --filter, then run lcc again.`,
    );
  });

  it.skipIf(process.getuid?.() === 0)('rejects an unreadable .git with PERMISSION_DENIED naming it (AC-19, review F-11)', async () => {
    const locked = join(scratch, 'locked-git');
    git(scratch, ['init', '--quiet', locked]);
    chmodSync(join(locked, '.git'), 0o000);
    try {
      const err = await rejection(probeRepository(locked));
      expect(err.code).toBe('PERMISSION_DENIED');
      expect(err.message).toBe(`cannot read ${q(join(locked, '.git'))}: permission denied`);
    } finally {
      chmodSync(join(locked, '.git'), 0o755);
    }
  });

  it.skipIf(process.getuid?.() === 0)('rejects a folder that can be listed but not entered with PERMISSION_DENIED (AC-19, review G-04)', async () => {
    const shut = join(scratch, 'shut');
    git(scratch, ['clone', '--quiet', repo.dir, shut]);
    chmodSync(shut, 0o644);
    try {
      const err = await rejection(probeRepository(shut));
      expect(err.code).toBe('PERMISSION_DENIED');
      expect(err.message).toBe(`cannot read ${q(shut)}: permission denied`);
    } finally {
      chmodSync(shut, 0o755);
    }
  });

  it.skipIf(process.getuid?.() === 0)('rejects an unreadable HEAD, objects or refs with PERMISSION_DENIED naming it (AC-19, review G-07)', async () => {
    const clone = join(scratch, 'parts');
    git(scratch, ['clone', '--quiet', repo.dir, clone]);
    for (const part of ['HEAD', 'objects', 'refs']) {
      const target = join(clone, '.git', part);
      chmodSync(target, 0o000);
      try {
        const err = await rejection(probeRepository(clone));
        expect(err.code, part).toBe('PERMISSION_DENIED');
        expect(err.message, part).toBe(`cannot read ${q(target)}: permission denied`);
      } finally {
        chmodSync(target, 0o755);
      }
    }
  });

  it.skipIf(process.getuid?.() === 0)('names the main repository objects, unreadable, from a linked working copy (AC-19, review G-07)', async () => {
    const main = join(scratch, 'main-of-wt');
    git(scratch, ['clone', '--quiet', repo.dir, main]);
    const wt = join(scratch, 'linked-wt-of-main');
    git(main, ['worktree', 'add', '--quiet', '--detach', wt]);
    const target = join(main, '.git', 'objects');
    chmodSync(target, 0o000);
    try {
      const err = await rejection(probeRepository(wt));
      expect(err.code).toBe('PERMISSION_DENIED');
      expect(err.message).toBe(`cannot read ${q(target)}: permission denied`);
    } finally {
      chmodSync(target, 0o755);
    }
  });

  it.skipIf(process.getuid?.() === 0)('rejects an unreadable folder with PERMISSION_DENIED (AC-19)', async () => {
    const locked = join(scratch, 'locked');
    mkdirSync(locked);
    chmodSync(locked, 0o000);
    try {
      const err = await rejection(probeRepository(locked));
      expect(err.code).toBe('PERMISSION_DENIED');
      expect(err.message).toMatch(new RegExp(`^cannot read ${q(locked).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: `));
    } finally {
      chmodSync(locked, 0o755);
    }
  });
});
