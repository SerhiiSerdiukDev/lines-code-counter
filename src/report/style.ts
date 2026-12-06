/** The report's single inlined stylesheet: design tokens as custom properties + base styles. */
export const STYLE = `
:root {
  --color-text: #1f2328;
  --color-muted: #59636e;
  --color-bg: #ffffff;
  --color-surface: #f6f8fa;
  --color-border: #d1d9e0;
  --color-accent: #0969da;
  --color-notice-bg: #fff8c5;
  --color-notice-border: #d4a72c;
  --font-body: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 16px;
  --space-4: 24px;
  --radius: 6px;
}
* { box-sizing: border-box; }
body { margin: 0 auto; max-width: 1100px; padding: var(--space-4); font: 15px/1.5 var(--font-body); color: var(--color-text); background: var(--color-bg); }
h1 { font-size: 24px; margin: 0 0 var(--space-2); }
h2 { font-size: 19px; margin: var(--space-4) 0 var(--space-2); }
code, .mono { font-family: var(--font-mono); font-size: 13px; }
.notice { padding: var(--space-2) var(--space-3); border: 1px solid var(--color-notice-border); background: var(--color-notice-bg); border-radius: var(--radius); margin-bottom: var(--space-3); }
.framing { color: var(--color-muted); font-size: 13px; margin: var(--space-1) 0 var(--space-2); }
.meta { display: grid; grid-template-columns: max-content 1fr; gap: var(--space-1) var(--space-3); margin: 0 0 var(--space-3); }
.meta dt { color: var(--color-muted); }
.meta dd { margin: 0; overflow-wrap: anywhere; }
section { margin-bottom: var(--space-4); }
table { border-collapse: collapse; width: 100%; font-size: 14px; }
th, td { padding: var(--space-1) var(--space-2); border-bottom: 1px solid var(--color-border); text-align: left; overflow-wrap: anywhere; }
th { background: var(--color-surface); font-weight: 600; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.controls { display: flex; flex-wrap: wrap; gap: var(--space-3); margin: var(--space-2) 0; }
.controls fieldset { border: 1px solid var(--color-border); border-radius: var(--radius); padding: var(--space-1) var(--space-2); margin: 0; }
.controls legend { font-size: 12px; color: var(--color-muted); padding: 0 var(--space-1); }
.controls button { font: inherit; padding: var(--space-1) var(--space-2); border: 1px solid var(--color-border); background: var(--color-bg); border-radius: var(--radius); cursor: pointer; }
.controls button[aria-pressed="true"] { background: var(--color-accent); border-color: var(--color-accent); color: #ffffff; }
.chart-box { position: relative; height: 420px; }
.incomplete { color: var(--color-muted); font-size: 13px; }
[hidden] { display: none !important; }
`;
