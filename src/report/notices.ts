/** Fixed report texts (AC-16) and the header naming what the report describes (AC-03, AC-17b). */
import { escapeHtml } from './escape.js';

export const INTERNAL_USE_NOTICE =
  "This report contains contributors' names and email addresses. It is meant for internal use within the team; do not share it outside.";

export const COMPOSITION_FRAMING =
  "A line is counted for whoever last changed it. These figures describe the codebase's composition; they are not a measure of anyone's productivity or contribution.";

/** `YYYY-MM-DD HH:MM:SS UTC`, independent of the system locale and time zone. */
export function formatUtc(isoDate: string): string {
  return `${new Date(isoDate).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}

export interface HeaderInput {
  readonly repoRoot: string;
  readonly headSha: string;
  readonly headDateUtc: string;
}

export function renderHeader({ repoRoot, headSha, headDateUtc }: HeaderInput): string {
  return [
    '<header>',
    '<h1>Codebase composition</h1>',
    '<dl class="meta">',
    `<dt>Repository root</dt><dd class="mono">${escapeHtml(repoRoot)}</dd>`,
    `<dt>Checked-out commit</dt><dd class="mono">${escapeHtml(headSha)}</dd>`,
    `<dt>Commit date</dt><dd>${escapeHtml(formatUtc(headDateUtc))}</dd>`,
    '</dl>',
    '</header>',
  ].join('\n');
}

export function renderFraming(): string {
  return `<p class="framing">${escapeHtml(COMPOSITION_FRAMING)}</p>`;
}
