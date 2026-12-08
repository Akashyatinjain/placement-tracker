import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testDbUrl =
  process.env.TEST_DATABASE_URL ||
  (process.env.CI ? process.env.DATABASE_URL : null) ||
  'postgresql://postgres@127.0.0.1:5434/placepilot_test?schema=public';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.js'],
    include: ['tests/unit/**/*.test.js', 'tests/unit/**/*.test.jsx', 'tests/integration/**/*.test.js'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    testTimeout: 15000,
    env: {
      DATABASE_URL: testDbUrl,
      DIRECT_URL: testDbUrl,
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
