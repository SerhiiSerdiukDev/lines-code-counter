// report — renders the ReportModel into one self-contained HTML string (escaped, Chart.js
// inlined, data as embedded JSON) and writes it atomically. No second chart library.
export { chartJsSource, renderCharts } from './charts.js';
export { escapeHtml, jsonForScript } from './escape.js';
export { formatCount, formatShare } from './format.js';
export { COMPOSITION_FRAMING, formatUtc, INTERNAL_USE_NOTICE, renderFraming, renderHeader } from './notices.js';
export { createOutputAdapter, removePendingTemps } from './output.js';
export type { OutputAdapter } from './output.js';
export { renderPage } from './page.js';
export { renderReport } from './render.js';
export { STYLE } from './style.js';
export { renderCompositionTables, renderSettings, table } from './tables.js';
export { VIEW_SWITCHER } from './viewSwitcher.js';
