/**
 * The report document shell (repo ADR-0004; contracts/cli.md §9.1): one offline HTML file with a
 * content security policy that allows only its own inline scripts and stylesheet, by hash.
 */
import { createHash } from 'node:crypto';

import { escapeHtml, jsonForScript } from './escape.js';
import { INTERNAL_USE_NOTICE } from './notices.js';
import { STYLE } from './style.js';

export interface PageInput {
  /** Plain text; escaped here. */
  readonly title: string;
  /** Trusted HTML rendered by src/report (repository text already escaped). */
  readonly header: string;
  readonly sections: readonly string[];
  /** Inline script bodies, in execution order. */
  readonly scripts: readonly string[];
  /** The `lcc-data` value. */
  readonly data: unknown;
}

function cspHash(source: string): string {
  return `'sha256-${createHash('sha256').update(source, 'utf8').digest('base64')}'`;
}

export function renderPage({ title, header, sections, scripts, data }: PageInput): string {
  for (const s of scripts) {
    if (/<\/script/i.test(s)) throw new Error('inline script must not contain </script');
  }
  const csp = [
    "default-src 'none'",
    `script-src ${scripts.map(cspHash).join(' ') || "'none'"}`,
    `style-src ${cspHash(STYLE)}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    `<title>lcc report — ${escapeHtml(title)}</title>`,
    `<style>${STYLE}</style>`,
    '</head>',
    '<body>',
    `<p class="notice" role="note">${escapeHtml(INTERNAL_USE_NOTICE)}</p>`,
    header,
    '<main>',
    ...sections,
    '</main>',
    `<script type="application/json" id="lcc-data">${jsonForScript(data)}</script>`,
    ...scripts.map((s) => `<script>${s}</script>`),
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
