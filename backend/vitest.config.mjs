import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorkspaceEnv } from '../scripts/load-workspace-env.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadWorkspaceEnv();

const testDbUrl =
  process.env.TEST_DATABASE_URL ||
  (process.env.CI ? process.env.DATABASE_URL : null) ||
  'postgresql://postgres@127.0.0.1:5434/placepilot_test?schema=public';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.js'],
    include: ['tests/unit/**/*.test.js', 'tests/integration/**/*.test.js'],
    exclude: ['node_modules/**'],
    testTimeout: 15000,
    env: {
      DATABASE_URL: testDbUrl,
      DIRECT_URL: testDbUrl,
    },
  },
  resolve: {
    alias: {
      '@placepilot/backend': path.resolve(__dirname, './src'),
    },
  },
});
