// analysis — pure domain: classify file types, attribute lines to authors, aggregate by month
// and year, precompute chart views. No I/O; imports only src/shared (and the ignore matcher).
export { assertTotals, composeAt } from './composition.js';
export type { Composition, CountedPath } from './composition.js';
export { buildIgnoreMatcher, isCounted } from './countedEntries.js';
export type { CountedContext, IgnoreMatcher, TreeEntry } from './countedEntries.js';
export { fileTypeOf, NO_EXTENSION } from './fileType.js';
export { resolveAuthors } from './identity.js';
export type { AliasOverride, AliasPersonInput, IdentityRow, Person, ResolvedAuthors } from './identity.js';
export type { PatternInEffect, ReportData, ReportModel } from './reportModel.js';
export { selectSamplePoints, utcMonthOf } from './samplePoints.js';
export type { SamplePoint, TimelineCommit } from './samplePoints.js';
export { buildTables, largestFirst } from './tables.js';
export type { TableRow, Tables } from './tables.js';
export { buildViews, checkViewTotals, MAX_SERIES, OTHERS_KEY, OTHERS_LABEL } from './views.js';
export type { ChartView, ChartViews, Dimension, Granularity, MonthComposition, Series } from './views.js';
