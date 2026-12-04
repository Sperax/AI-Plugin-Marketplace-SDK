import * as path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@sperax\/plugin-sdk\/client$/, replacement: path.join(__dirname, 'client/index.ts') },
      {
        find: /^@sperax\/plugin-sdk\/openapi$/,
        replacement: path.join(__dirname, 'openapi/index.ts'),
      },
      { find: /^@sperax\/plugin-sdk$/, replacement: path.join(__dirname, 'index.ts') },
      { find: /^@\//, replacement: `${path.join(__dirname)}/` },
    ],
  },
  test: {
    coverage: {
      include: ['client', 'openapi', '*.ts'],
      reporter: ['text', 'text-summary', 'json', 'lcov'],
    },
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.test.ts'],
    setupFiles: './tests/test-setup.ts',
  },
});
