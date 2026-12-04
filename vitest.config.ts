import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // Integration tests spawn the built CLI; build it once before the run.
    globalSetup: ['test/helpers/buildCli.ts'],
    testTimeout: 20_000,
  },
});
