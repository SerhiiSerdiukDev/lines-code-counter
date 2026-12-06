import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Everything lcc must leave untouched in an analysed repository (AC-21). */
export interface RepoState {
  readonly refs: string;
  readonly head: string;
  readonly status: string;
  readonly config: string;
  readonly index: string;
  /** Every path under .git (names and sizes): catches created lock or temp files. */
  readonly gitEntries: readonly string[];
  /** path → sha256 of every working-folder file outside .git. */
  readonly files: Readonly<Record<string, string>>;
}

const hash = (path: string): string =>
  existsSync(path) ? createHash('sha256').update(readFileSync(path)).digest('hex') : '(absent)';

function walk(dir: string, root: string, skipGit: boolean, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const full = join(dir, entry.name);
    if (skipGit && dir === root && entry.name === '.git') continue;
    if (entry.isDirectory()) walk(full, root, skipGit, out);
    else out.push(relative(root, full));
  }
}

/** Takes the snapshot without letting git refresh the index stat cache (GIT_OPTIONAL_LOCKS=0). */
export function snapshotRepoState(dir: string): RepoState {
  const git = (args: readonly string[]): string =>
    execFileSync('git', [...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' },
    });
  const gitDir = join(dir, '.git');
  const gitPaths: string[] = [];
  walk(gitDir, gitDir, false, gitPaths);
  const workPaths: string[] = [];
  walk(dir, dir, true, workPaths);
  return {
    refs: git(['for-each-ref', '--format=%(refname) %(objectname)']),
    head: git(['rev-parse', '--symbolic-full-name', 'HEAD']) + git(['rev-parse', 'HEAD']),
    status: git(['status', '--porcelain=v2', '--ignored', '-z']),
    config: hash(join(gitDir, 'config')),
    index: hash(join(gitDir, 'index')),
    gitEntries: gitPaths.map((p) => `${p} ${statSync(join(gitDir, p)).size}`),
    files: Object.fromEntries(workPaths.map((p) => [p, hash(join(dir, p))])),
  };
}

/**
 * Every file and folder under `dir` (`.git` included) with its mode and, for files, its content
 * hash: for targets that are not a normal clone (bare, empty, shallow, partial, plain folders).
 */
export function snapshotTree(dir: string): string[] {
  const out: string[] = [];
  const visit = (at: string): void => {
    for (const entry of readdirSync(at, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const full = join(at, entry.name);
      const st = statSync(full);
      if (entry.isDirectory()) {
        out.push(`${relative(dir, full)}/ ${st.mode.toString(8)}`);
        visit(full);
      } else {
        out.push(`${relative(dir, full)} ${st.mode.toString(8)} ${hash(full)}`);
      }
    }
  };
  visit(dir);
  return out;
}
