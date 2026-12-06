/** The whole report document from the ReportModel (ADR-0006; contracts/cli.md §9). */
import { basename } from 'node:path';

import type { ReportModel } from '../analysis/reportModel.js';
import { renderCharts } from './charts.js';
import { renderHeader } from './notices.js';
import { renderPage } from './page.js';
import { renderCompositionTables, renderSettings } from './tables.js';

export function renderReport(model: ReportModel): string {
  const charts = renderCharts(model.data.views.monthlyFileType.totals.some((t) => t > 0));
  return renderPage({
    title: basename(model.repoRoot),
    header: renderHeader({ repoRoot: model.repoRoot, headSha: model.head.sha, headDateUtc: model.head.committerDateUtc }),
    sections: [renderCompositionTables(model), ...charts.sections, renderSettings(model)],
    scripts: charts.scripts,
    data: model.data,
  });
}
