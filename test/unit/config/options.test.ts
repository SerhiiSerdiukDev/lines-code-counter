import { describe, expect, it } from 'vitest';

import { repoName, resolveReportPath } from '../../../src/config/options.js';

describe('config/options — repoName (cli.md §3)', () => {
  it.each([
    ['/home/test-user/code/web-app', 'web-app'],
    ['/home/test-user/code/Web App', 'Web-App'],
    ['/home/test-user/code/Web App/', 'Web-App'],
    ['/x/a  &&  b', 'a-b'],
    ['/x/-.hidden.-', 'hidden'],
    ['/x/...', 'repository'],
    ['/x/---', 'repository'],
    ['/x/Ünïcode', 'n-code'],
    ['/x/v1.2_rc', 'v1.2_rc'],
  ])('%s → %s', (root, name) => {
    expect(repoName(root)).toBe(name);
  });
});

describe('config/options — resolveReportPath (AC-01)', () => {
  const base = { cwd: '/home/test-user/reports', repoRoot: '/home/test-user/code/web-app' };

  it('defaults to <cwd>/<repo-name>-lcc.html', () => {
    expect(resolveReportPath({ ...base, outputIsDir: false })).toBe('/home/test-user/reports/web-app-lcc.html');
  });

  it('writes <repo-name>-lcc.html inside an existing folder', () => {
    expect(resolveReportPath({ ...base, output: '/tmp/out', outputIsDir: true })).toBe('/tmp/out/web-app-lcc.html');
  });

  it('uses any other path as the report file itself', () => {
    expect(resolveReportPath({ ...base, output: '/tmp/out/my.html', outputIsDir: false })).toBe('/tmp/out/my.html');
  });

  it('resolves a relative output against the cwd', () => {
    expect(resolveReportPath({ ...base, output: 'r.html', outputIsDir: false })).toBe('/home/test-user/reports/r.html');
  });
});
