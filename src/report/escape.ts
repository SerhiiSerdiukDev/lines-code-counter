/** The one escaping helper for repository-derived text (sad.md §8 Untrusted content; AC-16b). */
const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text → HTML text or attribute value. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

const JSON_UNSAFE = new RegExp('[<>&\\u2028\\u2029]', 'g');

/** JSON for a `<script type="application/json">` block: it cannot close the element. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(JSON_UNSAFE, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}
