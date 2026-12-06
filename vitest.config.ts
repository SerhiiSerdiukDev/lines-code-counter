import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Integration and browser tests spawn the built CLI; build it once before the run.
    globalSetup: ['test/helpers/buildCli.ts'],
    testTimeout: 20_000,
    projects: [
      {
        test: { name: 'default', include: ['test/**/*.test.ts'], exclude: ['test/browser/**'] },
      },
      {
        // Headless Chromium (playwright-core): `npm run test:browser`; needs
        // `npx playwright-core install --only-shell chromium` once (test-plan.md E2E-through-UI).
        test: { name: 'browser', include: ['test/browser/**/*.test.ts'], hookTimeout: 60_000 },
      },
    ],
  },
});
