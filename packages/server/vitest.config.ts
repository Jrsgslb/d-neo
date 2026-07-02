import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@ddz/shared': path.resolve(__dirname, '../shared/src/index.ts'),
    },
  },
  test: {
    setupFiles: ['./src/__tests__/setup.ts'],
  },
});
