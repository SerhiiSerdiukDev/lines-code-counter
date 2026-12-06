/**
 * The sample-point walk with incremental re-blame (ADR-0002) and the ReportModel assembly
 * (ADR-0006). Drives git only through GitPort; all counting rules live in `analysis`.
 */
import { assertTotals, composeAt, type Composition, type CountedPath } from '../analysis/composition.js';
import { buildIgnoreMatcher, isCounted } from '../analysis/countedEntries.js';
import { fileTypeOf } from '../analysis/fileType.js';
import { resolveAuthors } from '../analysis/identity.js';
import type { ReportModel } from '../analysis/reportModel.js';
import { selectSamplePoints } from '../analysis/samplePoints.js';
import { buildTables } from '../analysis/tables.js';
import { buildViews, type MonthComposition } from '../analysis/views.js';
import { GitFailedError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';
import type { AuthorKey, CommitSha, RelPath } from '../shared/types.js';
import type { Clock, GitPort, Phase, ProgressSink, TreeEntryWithBlob } from './ports.js';
import type { PreflightResult } from './preflight.js';
import { createProgress } from './progress.js';

export interface RunSettings {
  /** Concurrent blame processes; never changes the figures. */
  readonly jobs: number;
  readonly clock: Clock;
  readonly progress: ProgressSink;
}

export interface PhaseTiming {
  readonly phase: Phase;
  readonly ms: number;
}

export interface AnalysisResult {
  readonly model: ReportModel;
  readonly timings: readonly PhaseTiming[];
}

const HEARTBEAT_MS = 1_000;

/**
 * Runs `fn` over `items` with at most `limit` in flight; results keep the input order. After the
 * first failure no worker takes another item (review F-13).
 */
async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;
  const worker = async (): Promise<void> => {
    while (next < items.length && !failed) {
      const i = next;
      next += 1;
      try {
        results[i] = await fn(items[i] as T);
      } catch (err) {
        failed = true;
        throw err;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Re-raises a git failure with the sample point it happened at (contracts/cli.md §6). */
export async function atPoint<T>(month: string, sha: CommitSha, path: RelPath | undefined, step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (err) {
    if (err instanceof GitFailedError) {
      const forPath = path === undefined ? '' : ` for ${quoteForTerminal(path)}`;
      throw new GitFailedError(
        err.subcommand,
        err.detail,
        `git ${err.subcommand} failed at ${month} (${sha.slice(0, 12)})${forPath}: ${err.detail}`,
      );
    }
    throw err;
  }
}

const isRegular = (e: TreeEntryWithBlob): boolean => e.mode === '100644' || e.mode === '100755';
const isAttributesFile = (path: RelPath): boolean => path === '.gitattributes' || path.endsWith('/.gitattributes');

export async function runAnalysis(pre: PreflightResult, git: GitPort, settings: RunSettings): Promise<AnalysisResult> {
  const { repo } = pre;
  const { clock } = settings;
  // No progress line once the run has ended, even from a blame still in flight (review F-13).
  let open = true;
  const progress = createProgress(clock, (event) => {
    if (open) settings.progress(event);
  });
  const heartbeat = setInterval(() => progress.heartbeat(), HEARTBEAT_MS);
  heartbeat.unref();
  const timings: PhaseTiming[] = [];
  const timed = async <T>(phase: Phase, step: () => Promise<T>): Promise<T> => {
    const start = clock.now();
    const result = await step();
    timings.push({ phase, ms: clock.now() - start });
    return result;
  };

  try {
    // The whole-history passes fail "at" the checked-out commit (contracts/cli.md §6, review F-15).
    const headMonth = repo.headDateUtc.slice(0, 7);
    const points = await timed('reading history', async () => {
      progress.report({ phase: 'reading history', counts: [] });
      const timeline = await atPoint(headMonth, repo.headSha, undefined, () => git.readTimeline(repo.root, repo.headSha));
      return selectSamplePoints(timeline);
    });
    const resolved = await timed('resolving authors', async () => {
      progress.report({ phase: 'resolving authors', counts: [] });
      const rows = await atPoint(headMonth, repo.headSha, undefined, () => git.readIdentities(repo.root, repo.headSha));
      return resolveAuthors(rows, pre.aliases);
    });
    const authorOf = (sha: CommitSha): AuthorKey => {
      const key = resolved.authorOf.get(sha);
      if (key === undefined) throw new Error(`blame attributed lines to unknown commit ${sha}`);
      return key;
    };
    const matcher = buildIgnoreMatcher(pre.patterns.map((p) => p.pattern));

    const sampled = await timed('sampling', async () => {
      const months: MonthComposition[] = [];
      let carried = new Map<RelPath, CountedPath>();
      let prevSha: CommitSha | undefined;
      let prevBlobs = new Map<RelPath, string>();
      let binary = new Set<RelPath>();
      const lfsBlobs = new Map<string, boolean>();
      let composition: Composition | undefined;
      let binaryExcluded = 0;
      // Distinct names skipped at any sample point, not only at HEAD (review H-05).
      const invalidNames = new Set<RelPath>();

      for (const [index, { month, sha }] of points.entries()) {
        const step = { done: index, total: points.length, unit: 'sample points' };
        if (sha !== prevSha || composition === undefined) {
          const listed = (await atPoint(month, sha, undefined, () => git.listTree(repo.root, sha))).filter(isRegular);
          const tree = listed.filter((e) => e.invalidName !== true);
          for (const entry of listed) if (entry.invalidName === true) invalidNames.add(entry.path);
          const blobs = new Map(tree.map((e) => [e.path, e.blobSha]));

          // Binary judgement on each path's own content at this point: every path when the
          // committed attributes changed, else only paths whose regular-file blob is new or changed
          // (a symlink or submodule turned into a file has no previous blob, so it is new).
          const attributesChanged =
            prevSha === undefined ||
            [...blobs.keys(), ...prevBlobs.keys()].some((p) => isAttributesFile(p) && blobs.get(p) !== prevBlobs.get(p));
          if (attributesChanged) {
            binary = await atPoint(month, sha, undefined, () => git.binaryPaths(repo.root, sha, undefined));
          } else {
            const changed = [...blobs].filter(([p, blob]) => prevBlobs.get(p) !== blob).map(([p]) => p);
            const judged = await atPoint(month, sha, undefined, () => git.binaryPaths(repo.root, sha, changed));
            binary = new Set([...binary].filter((p) => blobs.has(p) && blobs.get(p) === prevBlobs.get(p)));
            for (const p of judged) binary.add(p);
          }

          const unknown = tree.filter((e) => !lfsBlobs.has(e.blobSha));
          if (unknown.length > 0) {
            const pointers = await atPoint(month, sha, undefined, () => git.lfsPointers(repo.root, unknown));
            for (const e of unknown) lfsBlobs.set(e.blobSha, pointers.has(e.path));
          }
          const lfsPointers = new Set(tree.filter((e) => lfsBlobs.get(e.blobSha) === true).map((e) => e.path));

          const counted = tree.filter((e) => isCounted(e, { matcher, binary, lfsPointers }));
          binaryExcluded = tree.filter((e) => binary.has(e.path) && !matcher(e.path)).length;

          const touched =
            prevSha === undefined
              ? new Set<RelPath>()
              : await atPoint(month, sha, undefined, () => git.touchedPaths(repo.root, prevSha ?? '', sha));
          // A path whose blob changed is re-blamed even if the touched list missed its name (review G-01).
          const toBlame = counted
            .filter((e) => !carried.has(e.path) || touched.has(e.path) || blobs.get(e.path) !== prevBlobs.get(e.path))
            .map((e) => e.path);

          let blamedCount = 0;
          progress.report({ phase: 'sampling', counts: [step, { done: 0, total: toBlame.length, unit: 'paths blamed' }] });
          const blamed = await mapLimit(toBlame, settings.jobs, async (path) => {
            const counts = await atPoint(month, sha, path, () => git.blameCounts(repo.root, sha, path));
            blamedCount += 1;
            progress.report({
              phase: 'sampling',
              counts: [step, { done: blamedCount, total: toBlame.length, unit: 'paths blamed' }],
            });
            return counts;
          });
          const fresh = new Map(toBlame.map((path, i) => [path, blamed[i] ?? new Map<CommitSha, number>()]));

          const next = new Map<RelPath, CountedPath>();
          for (const e of counted) {
            const counts = fresh.get(e.path) ?? carried.get(e.path)?.counts ?? new Map<CommitSha, number>();
            next.set(e.path, { path: e.path, fileType: fileTypeOf(e.path), counts });
          }
          carried = next;
          prevBlobs = blobs;
          composition = composeAt(carried.values(), authorOf);
        }
        assertTotals(composition, month);
        months.push({ month, composition });
        prevSha = sha;
      }
      progress.report({ phase: 'sampling', counts: [{ done: points.length, total: points.length, unit: 'sample points' }] });
      return { months, binaryExcluded, invalidNamesSkipped: invalidNames.size };
    });

    const head = sampled.months.at(-1)?.composition;
    if (head === undefined) throw new Error('no sample points');
    const model: ReportModel = {
      repoRoot: repo.root,
      head: { sha: repo.headSha, committerDateUtc: repo.headDateUtc },
      tables: buildTables(head, resolved.authors),
      data: { schemaVersion: 1, views: buildViews(sampled.months, resolved.authors) },
      patterns: pre.patterns,
      binaryExcluded: sampled.binaryExcluded,
      invalidNamesSkipped: sampled.invalidNamesSkipped,
      overrides: resolved.overrides,
    };
    return { model, timings };
  } finally {
    open = false;
    clearInterval(heartbeat);
  }
}
