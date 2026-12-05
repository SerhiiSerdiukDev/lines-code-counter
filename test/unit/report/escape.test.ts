import { describe, expect, it } from 'vitest';

import { escapeHtml, jsonForScript } from '../../../src/report/escape.js';

const LS = String.fromCharCode(0x2028);
const PS = String.fromCharCode(0x2029);

describe('report/escape — escapeHtml (AC-16b)', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  it('turns script and event-handler markup into inert text', () => {
    expect(escapeHtml('</script><script>alert(1)</script>')).toBe('&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escapeHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('keeps other text as written', () => {
    expect(escapeHtml('Тест Юзер — ok')).toBe('Тест Юзер — ok');
  });
});

describe('report/escape — jsonForScript (cli.md §9.1)', () => {
  it('escapes <, >, &, U+2028 and U+2029 so the block cannot be closed', () => {
    const json = jsonForScript({ name: `</script><script>alert(1)</script> & a${LS}b${PS}c` });
    expect(json).not.toMatch(/[<>&]/);
    expect(json).not.toContain(LS);
    expect(json).not.toContain(PS);
    expect(json).toContain('\\u003c/script\\u003e');
    expect(json).toContain('\\u0026');
    expect(json).toContain('\\u2028');
    expect(json).toContain('\\u2029');
  });

  it('round-trips to the same value', () => {
    const value = { a: `<b>&${LS}`, n: [1, 2], nested: { x: '>' } };
    expect(JSON.parse(jsonForScript(value))).toEqual(value);
  });
});
