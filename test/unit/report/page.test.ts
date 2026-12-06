import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { COMPOSITION_FRAMING, INTERNAL_USE_NOTICE, renderHeader, formatUtc } from '../../../src/report/notices.js';
import { escapeHtml } from '../../../src/report/escape.js';
import { renderPage } from '../../../src/report/page.js';
import { STYLE } from '../../../src/report/style.js';

const sha256 = (s: string) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;

function page() {
  return renderPage({
    title: 'web-app <x>',
    sections: ['<section id="s1">one</section>'],
    scripts: ['console.log("a");', 'console.log("b");'],
    data: { schemaVersion: 1, label: '</script><script>alert(1)</script>' },
    header: renderHeader({ repoRoot: '/home/test-user/code/<web>', headSha: 'a'.repeat(40), headDateUtc: '2024-03-01T10:05:09Z' }),
  });
}

describe('report/page — renderPage', () => {
  it('is one HTML document with the embedded data block', () => {
    const html = page();
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<script type="application/json" id="lcc-data">');
    const block = /<script type="application\/json" id="lcc-data">([^<]*)<\/script>/.exec(html);
    expect(JSON.parse(block?.[1] ?? '')).toEqual({ schemaVersion: 1, label: '</script><script>alert(1)</script>' });
    expect(html).toContain('<title>lcc report — web-app &lt;x&gt;</title>');
  });

  it('sets a CSP that allows only its own inline scripts and style, by hash (AC-01, AC-16b)', () => {
    const html = page();
    const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html)?.[1] ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain(`script-src ${sha256('console.log("a");')} ${sha256('console.log("b");')}`);
    expect(csp).toContain(`style-src ${sha256(STYLE)}`);
    expect(csp).not.toContain('unsafe-inline');
    expect(html).toContain(`<style>${STYLE}</style>`);
    expect(html).toContain('<script>console.log("a");</script>');
  });

  it('recomputes the hash when a script changes', () => {
    const a = renderPage({ title: 't', sections: [], scripts: ['x=1'], data: {}, header: '' });
    const b = renderPage({ title: 't', sections: [], scripts: ['x=2'], data: {}, header: '' });
    expect(a).toContain(sha256('x=1'));
    expect(b).toContain(sha256('x=2'));
  });

  it('puts the internal-use notice on the first screen, before any section (AC-16)', () => {
    const html = page();
    const notice = html.indexOf(escapeHtml(INTERNAL_USE_NOTICE));
    expect(notice).toBeGreaterThan(0);
    expect(notice).toBeLessThan(html.indexOf('<section id="s1">'));
    expect(INTERNAL_USE_NOTICE).toMatch(/names and email addresses/);
    expect(INTERNAL_USE_NOTICE).toMatch(/internal use/);
  });

  it('references nothing outside the file (offline NFR)', () => {
    const html = page();
    expect(html).not.toMatch(/https?:/i);
    expect(html).not.toMatch(/\bsrc\s*=/i);
    expect(html).not.toMatch(/\bhref\s*=/i);
    expect(html).not.toMatch(/url\(/i);
    expect(html).not.toMatch(/["'(]\/\//);
  });
});

describe('report/notices', () => {
  it('states last-changer attribution, composition, and not productivity (AC-16)', () => {
    expect(COMPOSITION_FRAMING).toMatch(/whoever last changed it/);
    expect(COMPOSITION_FRAMING).toMatch(/composition/);
    expect(COMPOSITION_FRAMING).toMatch(/not a measure of anyone's productivity or contribution/);
  });

  it('renders the analysed root, commit and UTC date, escaped (AC-03, AC-17b)', () => {
    const header = renderHeader({ repoRoot: '/r/<b>', headSha: 'f'.repeat(40), headDateUtc: '2024-03-01T10:05:09Z' });
    expect(header).toContain('/r/&lt;b&gt;');
    expect(header).toContain('f'.repeat(40));
    expect(header).toContain('2024-03-01 10:05:09 UTC');
  });

  it('formats dates in UTC with a fixed format', () => {
    expect(formatUtc('2024-12-31T23:59:59Z')).toBe('2024-12-31 23:59:59 UTC');
    expect(formatUtc('2025-01-01T01:00:00+02:00')).toBe('2024-12-31 23:00:00 UTC');
  });
});
