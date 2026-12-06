/** Table sections of the report (AC-03, AC-03b, AC-05, AC-06, AC-15b, AC-16). */
import type { ReportModel } from '../analysis/reportModel.js';
import { escapeHtml } from './escape.js';
import { formatCount, formatShare } from './format.js';
import { formatUtc, renderFraming } from './notices.js';

export interface Column {
  readonly label: string;
  readonly numeric?: boolean;
}

export interface TableInput {
  readonly caption?: string;
  readonly columns: readonly Column[];
  /** Plain-text cells; escaped here. */
  readonly rows: readonly (readonly string[])[];
  readonly footer?: readonly string[];
}

/** The shared table renderer: every caption, header and cell is escaped. */
export function table({ caption, columns, rows, footer }: TableInput): string {
  const cls = (i: number): string => (columns[i]?.numeric === true ? ' class="num"' : '');
  const row = (cells: readonly string[], tag: 'td' | 'th'): string =>
    `<tr>${cells.map((c, i) => `<${tag}${tag === 'th' ? ' scope="row"' : ''}${cls(i)}>${escapeHtml(c)}</${tag}>`).join('')}</tr>`;
  return [
    '<table>',
    caption === undefined ? '' : `<caption>${escapeHtml(caption)}</caption>`,
    `<thead><tr>${columns.map((c, i) => `<th scope="col"${cls(i)}>${escapeHtml(c.label)}</th>`).join('')}</tr></thead>`,
    `<tbody>${rows.map((r) => row(r, 'td')).join('')}</tbody>`,
    footer === undefined ? '' : `<tfoot>${row(footer, 'td')}</tfoot>`,
    '</table>',
  ].join('');
}

export function renderCompositionTables(model: ReportModel): string {
  const { tables, head } = model;
  const at = `At commit ${head.sha.slice(0, 12)} (${formatUtc(head.committerDateUtc)}), ${formatCount(tables.total)} surviving lines.`;
  const total = formatCount(tables.total);
  const totalShare = formatShare(tables.total === 0 ? 0 : 1);
  return [
    '<section id="by-file-type">',
    '<h2>Surviving lines by file type</h2>',
    `<p>${escapeHtml(at)}</p>`,
    table({
      columns: [{ label: 'File type' }, { label: 'Lines', numeric: true }, { label: 'Share', numeric: true }],
      rows: tables.byFileType.map((r) => [r.label, formatCount(r.lines), formatShare(r.share)]),
      footer: ['Total', total, totalShare],
    }),
    '</section>',
    '<section id="by-author">',
    '<h2>Surviving lines by author</h2>',
    renderFraming(),
    `<p>${escapeHtml(at)}</p>`,
    table({
      columns: [{ label: 'Author' }, { label: 'Email' }, { label: 'Lines', numeric: true }, { label: 'Share', numeric: true }],
      rows: tables.byAuthor.map((r) => [r.label, r.email ?? '', formatCount(r.lines), formatShare(r.share)]),
      footer: ['Total', '', total, totalShare],
    }),
    '</section>',
  ].join('\n');
}

const SOURCE_LABEL = { default: 'default', config: 'configuration file', cli: 'command line' } as const;

export function renderSettings(model: ReportModel): string {
  const files = model.binaryExcluded === 1 ? 'file' : 'files';
  const parts = [
    '<section id="settings">',
    '<h2>Ignore patterns in effect</h2>',
    `<p>${escapeHtml(`${formatCount(model.binaryExcluded)} ${files} excluded as binary at the checked-out commit, in addition to the patterns below.`)}</p>`,
    ...(model.invalidNamesSkipped === 0
      ? []
      : [
          `<p>${escapeHtml(
          model.invalidNamesSkipped === 1
            ? '1 file skipped at one or more sample points: its name is not valid UTF-8.'
            : `${formatCount(model.invalidNamesSkipped)} files skipped at one or more sample points: their names are not valid UTF-8.`,
          )}</p>`,
        ]),
    table({
      columns: [{ label: 'Pattern' }, { label: 'Source' }],
      rows: model.patterns.map((p) => [p.pattern, SOURCE_LABEL[p.source]]),
    }),
    '</section>',
  ];
  if (model.overrides.length > 0) {
    parts.push(
      '<section id="overrides">',
      "<h2>Alias list overrides of the repository's mailmap</h2>",
      '<p>For these addresses the alias list assigns a different person than the repository mailmap; the alias list was used.</p>',
      table({
        columns: [{ label: 'Address' }, { label: 'Repository mailmap' }, { label: 'Alias list (used)' }],
        rows: model.overrides.map((o) => [
          o.email,
          `${o.mailmap.name} <${o.mailmap.email}>`,
          `${o.alias.name} <${o.alias.email}>`,
        ]),
      }),
      '</section>',
    );
  }
  return parts.join('\n');
}
