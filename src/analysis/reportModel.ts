/**
 * The analysis → report contract (sad.md §5; ADR-0006): a plain, serialisable model. The report
 * renders tables and notices from it and embeds `data` as the JSON block (contracts/cli.md §9).
 */
import type { CommitSha } from '../shared/types.js';
import type { AliasOverride } from './identity.js';
import type { Tables } from './tables.js';
import type { ChartViews } from './views.js';

/** contracts/cli.md §9.2 — the embedded `lcc-data` block. */
export interface ReportData {
  readonly schemaVersion: 1;
  readonly views: ChartViews;
}

/** One ignore pattern in effect and where it came from (structurally config's PatternInEffect). */
export interface PatternInEffect {
  readonly pattern: string;
  readonly source: 'default' | 'config' | 'cli';
}

export interface ReportModel {
  /** Absolute path of the analysed repository root. */
  readonly repoRoot: string;
  readonly head: { readonly sha: CommitSha; readonly committerDateUtc: string };
  /** Current composition at the checked-out commit. */
  readonly tables: Tables;
  readonly data: ReportData;
  readonly patterns: readonly PatternInEffect[];
  /** Files excluded because git judges them binary (at the checked-out commit). */
  readonly binaryExcluded: number;
  /** Distinct files skipped because their names are not valid UTF-8, at any sample point (review H-05). */
  readonly invalidNamesSkipped: number;
  readonly overrides: readonly AliasOverride[];
}
