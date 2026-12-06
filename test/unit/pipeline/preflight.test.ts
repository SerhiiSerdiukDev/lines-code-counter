import { describe, expect, it } from 'vitest';

import type { RunOptions } from '../../../src/config/options.js';
import type { GitPort, OutputPort, RepoInfo } from '../../../src/pipeline/ports.js';
import { preflight } from '../../../src/pipeline/preflight.js';
import { AppError } from '../../../src/shared/errors.js';

const REPO: RepoInfo = {
  root: '/home/test-user/code/web-app',
  gitDir: '/home/test-user/code/web-app/.git',
  commonDir: '/home/test-user/code/web-app/.git',
  headSha: 'a'.repeat(40),
  headDateUtc: '2024-03-01T00:00:00Z',
};

interface Fakes {
  git: GitPort;
  output: OutputPort;
  calls: string[];
}

function fakes(over: { version?: () => Promise<void>; repo?: () => Promise<RepoInfo>; dirs?: string[]; writable?: string | undefined; realpaths?: Record<string, string> } = {}): Fakes {
  const calls: string[] = [];
  const unused = (name: string) => () => {
    calls.push(name);
    return Promise.reject(new Error(`${name} must not be called in preflight`));
  };
  const git: GitPort = {
    probeVersion: () => {
      calls.push('probeVersion');
      return over.version?.() ?? Promise.resolve();
    },
    probeRepository: () => {
      calls.push('probeRepository');
      return over.repo?.() ?? Promise.resolve(REPO);
    },
    readTimeline: unused('readTimeline'),
    readIdentities: unused('readIdentities'),
    touchedPaths: unused('touchedPaths'),
    listTree: unused('listTree'),
    binaryPaths: unused('binaryPaths'),
    lfsPointers: unused('lfsPointers'),
    blameCounts: unused('blameCounts'),
  };
  const output: OutputPort = {
    isDirectory: (p) => {
      calls.push('isDirectory');
      return Promise.resolve((over.dirs ?? []).includes(p));
    },
    realpath: (p) => {
      calls.push('realpath');
      return Promise.resolve(over.realpaths?.[p] ?? p);
    },
    probeWritable: () => {
      calls.push('probeWritable');
      return Promise.resolve(over.writable);
    },
    writeAtomic: unused('writeAtomic'),
  };
  return { git, output, calls };
}

const base: RunOptions = { repoPath: '/home/test-user/code/web-app', ignore: [], jobs: 2, verbose: false };
const CWD = '/home/test-user/reports';

async function failure(p: Promise<unknown>): Promise<AppError> {
  try {
    await p;
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected an AppError');
}

describe('pipeline/preflight — cli.md §7 order', () => {
  it('passes and returns the parsed configuration, patterns, aliases, repo and report path', async () => {
    const f = fakes();
    const cfg = '{"ignore":["*.snap"],"aliases":[{"name":"Test User","emails":["tu@example.test","old@example.test"]}]}';
    const res = await preflight({ ...base, configPath: '/home/test-user/lcc.json', ignore: ['e2e/'] }, cfg, f, CWD);
    expect(res.repo).toEqual(REPO);
    expect(res.reportPath).toBe('/home/test-user/reports/web-app-lcc.html');
    expect(res.patterns.slice(-2)).toEqual([
      { pattern: '*.snap', source: 'config' },
      { pattern: 'e2e/', source: 'cli' },
    ]);
    expect(res.aliases.get('old@example.test')?.key).toBe('tu@example.test');
    expect(f.calls).toEqual(['probeVersion', 'probeRepository', 'realpath', 'probeWritable']);
  });

  it('row 2: an invalid configuration file stops before git is touched (config invalid and git missing → only config)', async () => {
    const f = fakes({ version: () => Promise.reject(new AppError('GIT_MISSING', 'git was not found')) });
    const err = await failure(preflight({ ...base, configPath: '/c.json' }, '{"x":1}', f, CWD));
    expect(err.code).toBe('CONFIG_INVALID');
    expect(f.calls).toEqual([]);
  });

  it('row 3: an invalid pattern stops before the alias check and git', async () => {
    const f = fakes();
    const cfg = '{"ignore":["!x"],"aliases":[{"name":"A","emails":["a@example.test"]},{"name":"B","emails":["a@example.test"]}]}';
    const err = await failure(preflight({ ...base, configPath: '/c.json' }, cfg, f, CWD));
    expect(err.code).toBe('IGNORE_PATTERN_INVALID');
    expect(f.calls).toEqual([]);
  });

  it('row 4: an alias conflict stops before git', async () => {
    const f = fakes();
    const cfg = '{"aliases":[{"name":"A","emails":["a@example.test"]},{"name":"B","emails":["A@example.test"]}]}';
    expect((await failure(preflight({ ...base, configPath: '/c.json' }, cfg, f, CWD))).code).toBe('ALIAS_CONFLICT');
    expect(f.calls).toEqual([]);
  });

  it('rows 5–6: git missing or too old stops before the repository probe', async () => {
    for (const code of ['GIT_MISSING', 'GIT_TOO_OLD'] as const) {
      const f = fakes({ version: () => Promise.reject(new AppError(code, 'x')) });
      expect((await failure(preflight(base, undefined, f, CWD))).code).toBe(code);
      expect(f.calls).toEqual(['probeVersion']);
    }
  });

  it('rows 7–8: a bad or incomplete clone stops before the output checks (AC-18)', async () => {
    for (const code of ['NOT_A_CLONE', 'PERMISSION_DENIED', 'INCOMPLETE_CLONE'] as const) {
      const f = fakes({ repo: () => Promise.reject(new AppError(code, 'x')) });
      expect((await failure(preflight(base, undefined, f, CWD))).code).toBe(code);
      expect(f.calls).toEqual(['probeVersion', 'probeRepository']);
    }
  });

  it('row 9: the default output inside the repository is refused (AC-02c)', async () => {
    const f = fakes();
    const err = await failure(preflight(base, undefined, f, '/home/test-user/code/web-app'));
    expect(err.code).toBe('OUTPUT_INSIDE_REPO');
    expect(err.message).toBe(
      '"/home/test-user/code/web-app/web-app-lcc.html" is inside the analysed repository "/home/test-user/code/web-app"; lcc never writes into it. Choose a location outside it with --output',
    );
    expect(f.calls).not.toContain('probeWritable');
  });

  it('row 9: an output inside the git directory or a linked copy’s common dir is refused', async () => {
    const linked = { ...REPO, root: '/home/test-user/wt', gitDir: '/home/test-user/code/web-app/.git/worktrees/wt' };
    for (const output of ['/home/test-user/code/web-app/.git/r.html', '/home/test-user/code/web-app/r.html']) {
      const f = fakes({ repo: () => Promise.resolve(linked) });
      expect((await failure(preflight({ ...base, outputPath: output }, undefined, f, CWD))).code).toBe('OUTPUT_INSIDE_REPO');
    }
  });

  it('row 9: a symlinked folder resolving into the repository is refused', async () => {
    const f = fakes({ realpaths: { '/tmp/link': '/home/test-user/code/web-app/sub' } });
    const err = await failure(preflight({ ...base, outputPath: '/tmp/link/r.html' }, undefined, f, CWD));
    expect(err.code).toBe('OUTPUT_INSIDE_REPO');
  });

  it('row 9: a sibling folder sharing the prefix is allowed', async () => {
    const f = fakes();
    const res = await preflight({ ...base, outputPath: '/home/test-user/code/web-app-other/r.html' }, undefined, f, CWD);
    expect(res.reportPath).toBe('/home/test-user/code/web-app-other/r.html');
  });

  it('row 9: an existing output folder receives <repo-name>-lcc.html', async () => {
    const f = fakes({ dirs: ['/tmp/out'] });
    const res = await preflight({ ...base, outputPath: '/tmp/out' }, undefined, f, CWD);
    expect(res.reportPath).toBe('/tmp/out/web-app-lcc.html');
  });

  it('row 10: an unwritable output folder is named (AC-19)', async () => {
    const f = fakes({ writable: 'permission denied' });
    const err = await failure(preflight({ ...base, outputPath: '/srv/locked/r.html' }, undefined, f, CWD));
    expect(err.code).toBe('PERMISSION_DENIED');
    expect(err.message).toBe('cannot write "/srv/locked": permission denied');
  });
});
