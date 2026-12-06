import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { readTimeline } from '../../../src/git/history.js';
import { readIdentities } from '../../../src/git/identities.js';
import { createEmptyWorkTree, removeEmptyWorkTree } from '../../../src/git/tempDir.js';
import { touchedPaths } from '../../../src/git/touched.js';
import { createTempRepo, type TempRepo } from '../../helpers/tempRepo.js';

const ada = { name: 'Test User', email: 'tu@example.test' };
const old = { name: 'T. User (old)', email: 'tu-old@example.test' };
const bob = { name: 'Other User', email: 'other@example.test' };

describe('git/history, identities, touched', () => {
  let repo: TempRepo;
  const sha: Record<string, string> = {};
  let emptyTree: string;

  beforeAll(() => {
    repo = createTempRepo();
    sha.c1 = repo.commit({ 'a.txt': '1\n', 'b.txt': 'b\n' }, { author: old, date: '2024-01-10T10:00:00Z', message: 'c1' });
    sha.c2 = repo.commit({ 'a.txt': '1\n2\n' }, { author: ada, date: '2024-01-20T10:00:00+05:00', message: 'c2' });
    // side branch edits side.txt; merged into main later with --no-ff
    repo.git(['switch', '--quiet', '-c', 'side']);
    sha.s1 = repo.commit({ 'side.txt': 's\n' }, { author: bob, date: '2024-02-05T10:00:00Z', message: 's1' });
    repo.git(['switch', '--quiet', 'main']);
    sha.c3 = repo.commit({ 'b.txt': 'b2\n' }, { author: ada, date: '2024-02-10T10:00:00Z', message: 'c3' });
    sha.c4 = repo.commit({ 'b.txt': 'b\n' }, { author: ada, date: '2024-02-11T10:00:00Z', message: 'c4 revert b' });
    repo.git(['merge', '--quiet', '--no-ff', '-m', 'merge side', 'side']);
    sha.m = repo.git(['rev-parse', 'HEAD']);
    repo.git(['mv', 'a.txt', 'renamed.txt']);
    repo.git(['commit', '--quiet', '-m', 'rename']);
    sha.r = repo.git(['rev-parse', 'HEAD']);
    sha.mm = repo.commit(
      { '.mailmap': 'Test User <tu@example.test> <tu-old@example.test>\n' },
      { author: ada, date: '2024-03-01T10:00:00Z', message: 'mailmap' },
    );
    // A dirty, uncommitted .mailmap that would remap Other User — must be ignored (AC-21).
    writeFileSync(join(repo.dir, '.mailmap'), 'Hijacked <hijack@example.test> <other@example.test>\nHijacked <hijack@example.test> <tu@example.test>\n');
    emptyTree = createEmptyWorkTree();
  });

  afterAll(() => {
    removeEmptyWorkTree(emptyTree);
    repo.cleanup();
  });

  it('reads the first-parent timeline newest first with UTC dates (AC-08)', async () => {
    const timeline = await readTimeline(repo.dir, sha.mm ?? '');
    expect(timeline.map((c) => c.sha)).toEqual([sha.mm, sha.r, sha.m, sha.c4, sha.c3, sha.c2, sha.c1]);
    expect(timeline.at(-2)).toEqual({ sha: sha.c2, committerDateUtc: '2024-01-20T05:00:00Z' });
    expect(timeline.map((c) => c.sha)).not.toContain(sha.s1);
  });

  it('reads every reachable commit with raw and committed-mailmap identities (AC-13, AC-21)', async () => {
    const rows = await readIdentities(repo.dir, sha.mm ?? '', emptyTree);
    expect(rows).toHaveLength(8);
    const c1 = rows.find((r) => r.sha === sha.c1);
    expect(c1).toEqual({
      sha: sha.c1,
      rawEmail: 'tu-old@example.test',
      rawName: 'T. User (old)',
      mappedEmail: 'tu@example.test',
      mappedName: 'Test User',
      committerDateUtc: '2024-01-10T10:00:00Z',
    });
    const s1 = rows.find((r) => r.sha === sha.s1);
    expect(s1?.mappedEmail).toBe('other@example.test');
    expect(s1?.mappedName).toBe('Other User');
    expect(rows.some((r) => r.mappedName === 'Hijacked')).toBe(false);
  });

  it('maps nothing when HEAD has no .mailmap', async () => {
    const rows = await readIdentities(repo.dir, sha.r ?? '', emptyTree);
    const c1 = rows.find((r) => r.sha === sha.c1);
    expect(c1?.mappedEmail).toBe('tu-old@example.test');
    expect(rows.some((r) => r.mappedName === 'Hijacked')).toBe(false);
  });

  it('touches a path changed and reverted inside the interval', async () => {
    const touched = await touchedPaths(repo.dir, sha.c2 ?? '', sha.c4 ?? '');
    expect([...touched].sort()).toEqual(['b.txt']);
  });

  it('touches a side-branch edit at the merge, diffed against the first parent', async () => {
    const touched = await touchedPaths(repo.dir, sha.c4 ?? '', sha.m ?? '');
    expect([...touched].sort()).toEqual(['side.txt']);
  });

  it('touches both sides of a rename', async () => {
    const touched = await touchedPaths(repo.dir, sha.m ?? '', sha.r ?? '');
    expect([...touched].sort()).toEqual(['a.txt', 'renamed.txt']);
  });

  it('touches nothing for an empty interval', async () => {
    expect((await touchedPaths(repo.dir, sha.c4 ?? '', sha.c4 ?? '')).size).toBe(0);
  });

  it('handles paths with spaces, quotes and newlines verbatim', async () => {
    const odd = 'we"ird\nname é.txt';
    const before = repo.git(['rev-parse', 'HEAD']);
    writeFileSync(join(repo.dir, odd), 'x\n');
    repo.git(['add', '--', odd]);
    repo.git(['commit', '--quiet', '-m', 'odd']);
    const after = repo.git(['rev-parse', 'HEAD']);
    expect([...(await touchedPaths(repo.dir, before, after))]).toEqual([odd]);
  });

  it('creates and removes the empty work tree outside the repository', () => {
    const dir = createEmptyWorkTree();
    expect(existsSync(dir)).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
    expect(dir.startsWith(repo.dir)).toBe(false);
    removeEmptyWorkTree(dir);
    expect(existsSync(dir)).toBe(false);
  });
});

/**
 * A name that starts with a newline or a byte-order mark comes back exactly as committed, also when
 * the file changes and changes back within one interval, so its blob alone would not show it
 * (review G-01, H-14).
 */
describe('git/touched — names starting with a newline or U+FEFF', () => {
  const NL = '\nnl.ts';
  const BOM = '﻿bom.ts';
  let repo: TempRepo;
  const sha: Record<string, string> = {};

  beforeAll(() => {
    repo = createTempRepo();
    const at = (date: string) => ({ author: { name: 'Test User', email: 'tu@example.test' }, date, message: date });
    sha.base = repo.commit({ 'a.ts': 'a\n' }, at('2024-01-01T00:00:00Z'));
    sha.add = repo.commit({ [NL]: 'x\n', [BOM]: 'y\n', 'plain.ts': 'p\n' }, at('2024-01-02T00:00:00Z'));
    sha.edit = repo.commit({ [NL]: 'x\nchanged\n', [BOM]: 'y\nchanged\n' }, at('2024-01-03T00:00:00Z'));
    sha.revert = repo.commit({ [NL]: 'x\n', [BOM]: 'y\n' }, at('2024-01-04T00:00:00Z'));
  });
  afterAll(() => repo.cleanup());

  it('keeps each name exactly, with no stripped or extra entries', async () => {
    expect([...(await touchedPaths(repo.dir, sha.base ?? '', sha.add ?? ''))].sort()).toEqual([NL, BOM, 'plain.ts'].sort());
  });

  it('reports a change-and-revert within one interval, though the blob is unchanged', async () => {
    expect(repo.git(['rev-parse', `${sha.add}:${NL}`])).toBe(repo.git(['rev-parse', `${sha.revert}:${NL}`]));
    expect([...(await touchedPaths(repo.dir, sha.add ?? '', sha.revert ?? ''))].sort()).toEqual([NL, BOM].sort());
  });
});
