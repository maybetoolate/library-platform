import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@lib/core': `${root}packages/core/src/index.ts`,
      '@lib/db': `${root}packages/db/src/index.ts`,
      '@lib/messaging': `${root}packages/messaging/src/index.ts`,
      '@lib/storage': `${root}packages/storage/src/index.ts`,
    },
  },
  test: {
    environment: 'node',
    include: ['packages/**/*.test.ts', 'services/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'lcov'],
      include: ['packages/*/src/**/*.ts', 'services/*/src/**/*.ts'],
    },
  },
});
