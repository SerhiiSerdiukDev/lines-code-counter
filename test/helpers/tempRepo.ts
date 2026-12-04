import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Author {
  name: string;
  email: string;
}

export interface TempRepo {
  dir: string;
  /** Writes `files` (path → content) and commits them as `author` at ISO `date`. Returns the SHA. */
  commit: (files: Record<string, string>, opts: { author: Author; date: string; message: string }) => string;
  git: (args: readonly string[]) => string;
  cleanup: () => void;
}

const DEFAULT_AUTHOR: Author = { name: 'Test Author', email: 'author@example.test' };

function gitEnv(author: Author, date: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GIT_AUTHOR_NAME: author.name,
    GIT_AUTHOR_EMAIL: author.email,
    GIT_AUTHOR_DATE: date,
    GIT_COMMITTER_NAME: author.name,
    GIT_COMMITTER_EMAIL: author.email,
    GIT_COMMITTER_DATE: date,
    // Isolate from the operator's global/system git config.
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  };
}

/** Creates an empty git repo in a fresh temp dir with deterministic identity and dates. */
export function createTempRepo(): TempRepo {
  const dir = mkdtempSync(join(tmpdir(), 'lcc-test-'));
  const git = (args: readonly string[], env = gitEnv(DEFAULT_AUTHOR, '2024-01-01T00:00:00Z')): string =>
    execFileSync('git', [...args], { cwd: dir, env, encoding: 'utf8' }).trim();

  git(['init', '--quiet', '--initial-branch=main']);

  return {
    dir,
    git: (args) => git(args),
    commit: (files, { author, date, message }) => {
      for (const [path, content] of Object.entries(files)) writeFileSync(join(dir, path), content);
      git(['add', '--', ...Object.keys(files)]);
      git(['commit', '--quiet', '-m', message], gitEnv(author, date));
      return git(['rev-parse', 'HEAD']);
    },
    cleanup: () => {
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
