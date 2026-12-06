// pipeline — application layer (ADR-0005): ports, the fail-closed preflight and the sample-point
// walk. Imports analysis, config and shared; drives git and report only through its ports.
export type { Clock, Count, GitPort, OutputPort, Phase, ProgressEvent, ProgressSink, RepoInfo, TreeEntryWithBlob } from './ports.js';
export { preflight } from './preflight.js';
export type { PreflightResult } from './preflight.js';
export { createProgress, PROGRESS_EVERY_MS, PROGRESS_START_MS } from './progress.js';
export type { Progress } from './progress.js';
export { atPoint, runAnalysis } from './run.js';
export type { AnalysisResult, PhaseTiming, RunSettings } from './run.js';
